export type TradeSegment =
  | "equity_cash"
  | "futures_options"
  | "crypto_spot"
  | "crypto_futures";

export interface TradeExecution {
  id: string;
  kind: "entry" | "exit";
  quantity: number;
  price: number;
  fees: number;
  executed_at: string;
  exit_reason?: string | null;
}

export interface TradeRecord {
  id: string;
  trade_code: string;
  segment: TradeSegment;
  symbol: string;
  instrument_name?: string | null;
  exchange: string;
  broker_name?: string | null;
  side: "buy" | "sell";
  product: string;
  status: "open" | "partially_closed" | "closed";
  lot_size: number;
  contract_multiplier: number;
  leverage?: number | null;
  entry_at: string;
  exit_at?: string | null;
  stop_loss?: number | null;
  target_price?: number | null;
  capital_allocated?: number | null;
  strategy?: string | null;
  notes?: string | null;
  created_at: string;
  trade_executions: TradeExecution[];
}

export interface JournalRecord {
  id: string;
  trade_id?: string | null;
  entry_reasoning?: string | null;
  strategy_note?: string | null;
  market_conditions?: string | null;
  timeframe?: string | null;
  setup_quality?: number | null;
  emotional_state?: string | null;
  lessons?: string | null;
  tags?: string | null;
  created_at: string;
}

export interface Realization {
  entryPrice: number;
  exitPrice: number;
  quantity: number;
  netPnl: number;
  executedAt: string;
}

export interface TradeCalculation {
  openQuantity: number;
  averageEntry: number | null;
  realizedPnl: number;
  unrealizedPnl: null;
  realizations: Realization[];
}

const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function calculatePositionSize(
  capital: number,
  riskPercent: number,
  entry: number,
  stop: number,
  multiplier = 1,
  lotSize = 1,
) {
  if (![capital, riskPercent, entry, stop, multiplier, lotSize].every(Number.isFinite)) {
    throw new Error("Enter valid numbers for every field.");
  }
  if (capital <= 0 || entry <= 0 || stop <= 0 || multiplier <= 0 || lotSize <= 0) {
    throw new Error("Capital, prices, multiplier, and lot size must be greater than zero.");
  }
  if (riskPercent <= 0 || riskPercent > 100) {
    throw new Error("Risk percentage must be greater than 0 and no more than 100.");
  }
  const riskAmount = (capital * riskPercent) / 100;
  const riskPerUnit = Math.abs(entry - stop) * multiplier;
  if (riskPerUnit === 0) throw new Error("Stop loss cannot equal the entry price.");
  const rawQuantity = riskAmount / riskPerUnit;
  const quantity = Math.floor(rawQuantity / lotSize + Number.EPSILON * 10) * lotSize;
  return {
    riskAmount: roundMoney(riskAmount),
    riskPerUnit: roundMoney(riskPerUnit),
    rawQuantity,
    quantity,
    lots: quantity / lotSize,
  };
}

export function calculateTrade(trade: TradeRecord): TradeCalculation {
  const executions = [...trade.trade_executions].sort((a, b) => {
    const timeDifference = new Date(a.executed_at).getTime() - new Date(b.executed_at).getTime();
    return timeDifference || (a.kind === "entry" ? -1 : 1);
  });
  const lots: Array<{ quantity: number; price: number; fees: number }> = [];
  const realizations: Realization[] = [];
  const direction = trade.side === "buy" ? 1 : -1;
  const multiplier = Number(trade.contract_multiplier) || 1;

  for (const execution of executions) {
    const quantity = Number(execution.quantity);
    const price = Number(execution.price);
    const fees = Number(execution.fees ?? 0);
    if (execution.kind === "entry") {
      lots.push({ quantity, price, fees });
      continue;
    }
    let remaining = quantity;
    while (remaining > 0 && lots.length > 0) {
      const lot = lots[0];
      if (!lot) break;
      const matched = Math.min(remaining, lot.quantity);
      const entryFees = lot.quantity === 0 ? 0 : (lot.fees * matched) / lot.quantity;
      const exitFees = (fees * matched) / quantity;
      const gross = direction * (price - lot.price) * matched * multiplier;
      realizations.push({
        entryPrice: lot.price,
        exitPrice: price,
        quantity: matched,
        netPnl: gross - entryFees - exitFees,
        executedAt: execution.executed_at,
      });
      lot.quantity -= matched;
      lot.fees -= entryFees;
      remaining -= matched;
      if (lot.quantity <= Number.EPSILON) lots.shift();
    }
  }

  const openQuantity = lots.reduce((total, lot) => total + lot.quantity, 0);
  const weightedEntry = lots.reduce((total, lot) => total + lot.price * lot.quantity, 0);
  return {
    openQuantity,
    averageEntry: openQuantity > 0 ? weightedEntry / openQuantity : null,
    realizedPnl: roundMoney(realizations.reduce((total, result) => total + result.netPnl, 0)),
    unrealizedPnl: null,
    realizations,
  };
}

export function summarizeTrades(trades: TradeRecord[]) {
  const results = trades.map((trade) => ({ trade, calculation: calculateTrade(trade) }));
  const closed = results.filter(({ trade }) => trade.status === "closed");
  const values = closed.map(({ calculation }) => calculation.realizedPnl);
  const wins = values.filter((value) => value > 0);
  const losses = values.filter((value) => value < 0);
  const grossProfit = wins.reduce((total, value) => total + value, 0);
  const grossLoss = losses.reduce((total, value) => total + value, 0);
  const realizedPnl = results.reduce((total, { calculation }) => total + calculation.realizedPnl, 0);
  const byDate = new Map<string, number>();
  for (const { trade, calculation } of results) {
    for (const realization of calculation.realizations) {
      const day = realization.executedAt.slice(0, 10);
      byDate.set(day, (byDate.get(day) ?? 0) + realization.netPnl);
    }
    if (calculation.realizations.length === 0 && trade.status === "closed") {
      const day = (trade.exit_at ?? trade.entry_at).slice(0, 10);
      byDate.set(day, (byDate.get(day) ?? 0) + calculation.realizedPnl);
    }
  }
  const dailyPnl = [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, pnl]) => ({ date, pnl: roundMoney(pnl) }));
  let equity = 0;
  const equityCurve = dailyPnl.map(({ date, pnl }) => {
    equity += pnl;
    return { date, equity: roundMoney(equity) };
  });
  const highWater = equityCurve.reduce((max, point) => Math.max(max, point.equity), 0);
  const maxDrawdown = equityCurve.reduce(
    (max, point) => Math.max(max, highWater - point.equity),
    0,
  );

  return {
    tradeCount: trades.length,
    openCount: trades.filter((trade) => trade.status !== "closed").length,
    closedCount: closed.length,
    winRate: closed.length ? (wins.length / closed.length) * 100 : 0,
    realizedPnl: roundMoney(realizedPnl),
    grossProfit: roundMoney(grossProfit),
    grossLoss: roundMoney(grossLoss),
    profitFactor: grossLoss < 0 ? grossProfit / Math.abs(grossLoss) : null,
    expectancy: values.length ? roundMoney(values.reduce((sum, value) => sum + value, 0) / values.length) : 0,
    averageWin: wins.length ? roundMoney(grossProfit / wins.length) : 0,
    averageLoss: losses.length ? roundMoney(grossLoss / losses.length) : 0,
    maxDrawdown: roundMoney(maxDrawdown),
    dailyPnl,
    equityCurve,
  };
}

export function formatCurrency(value: number | null | undefined, currency = "INR") {
  if (value == null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(value);
}

export function segmentLabel(segment: TradeSegment) {
  return {
    equity_cash: "Equity",
    futures_options: "F&O",
    crypto_spot: "Crypto spot",
    crypto_futures: "Crypto futures",
  }[segment];
}