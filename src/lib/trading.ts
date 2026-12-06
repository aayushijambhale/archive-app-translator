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
  let peak = 0;
  const maxDrawdown = equityCurve.reduce((max, point) => {
    peak = Math.max(peak, point.equity);
    return Math.max(max, peak - point.equity);
  }, 0);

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

export type AdvancedCalculatorId =
  | "risk-reward"
  | "fees-estimate"
  | "break-even"
  | "leverage"
  | "compounding"
  | "profit-target"
  | "trailing-stop"
  | "options-pnl"
  | "futures-pnl"
  | "crypto-liquidation"
  | "portfolio-risk"
  | "drawdown";

export type CalculatorResult = { label: string; value: number; format: "currency" | "number" | "percent" | "ratio" };

function positive(value: number, label: string) {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${label} must be greater than zero.`);
  return value;
}

function nonNegative(value: number, label: string) {
  if (!Number.isFinite(value) || value < 0) throw new Error(`${label} cannot be negative.`);
  return value;
}

function getNumber(values: Record<string, string>, name: string) {
  const raw = values[name]?.trim();
  if (!raw) throw new Error("Complete the required inputs to see a result.");
  const result = Number(raw);
  if (!Number.isFinite(result)) throw new Error("Enter valid numbers for every input.");
  return result;
}

export function calculateAdvanced(
  calculator: AdvancedCalculatorId,
  values: Record<string, string>,
): { results: CalculatorResult[]; disclaimer?: string } {
  const side = values["side"] === "sell" ? -1 : 1;
  const multiplier = positive(Number(values["multiplier"] || 1), "Contract multiplier");
  switch (calculator) {
    case "risk-reward": {
      const entry = positive(getNumber(values, "entry"), "Entry price");
      const stop = positive(getNumber(values, "stop"), "Stop loss");
      const target = positive(getNumber(values, "target"), "Target price");
      const quantity = positive(getNumber(values, "quantity"), "Quantity");
      const capital = values["capital"] ? positive(getNumber(values, "capital"), "Capital") : null;
      const loss = Math.abs(entry - stop) * quantity * multiplier;
      const gain = side * (target - entry) * quantity * multiplier;
      return {
        results: [
          { label: "Potential loss", value: roundMoney(loss), format: "currency" },
          { label: "Potential profit", value: roundMoney(gain), format: "currency" },
          { label: "Reward / risk", value: loss ? gain / loss : 0, format: "ratio" },
          ...(capital ? [{ label: "Risk of capital", value: (loss / capital) * 100, format: "percent" as const }] : []),
        ],
      };
    }
    case "break-even": {
      const entry = positive(getNumber(values, "entry"), "Entry price");
      const quantity = positive(getNumber(values, "quantity"), "Quantity");
      const fees = nonNegative(Number(values["fees"] || 0), "Fees");
      const feePerUnit = fees / (quantity * multiplier);
      return { results: [
        { label: "Break-even price", value: entry + side * feePerUnit, format: "currency" },
        { label: "Fees per unit", value: feePerUnit, format: "currency" },
      ], disclaimer: "Estimated from the fees entered; it is not a broker contract note." };
    }
    case "fees-estimate": {
      const entry = positive(getNumber(values, "entry"), "Entry price");
      const exit = positive(getNumber(values, "exit"), "Exit price");
      const quantity = positive(getNumber(values, "quantity"), "Quantity");
      const turnover = (entry + exit) * quantity * multiplier;
      const brokerage = (turnover * nonNegative(Number(values["brokerage_percent"] || 0), "Brokerage rate")) / 100;
      const exchange = (turnover * nonNegative(Number(values["exchange_percent"] || 0), "Exchange / other rate")) / 100;
      const transactionTax = (turnover * nonNegative(Number(values["transaction_tax_percent"] || 0), "Transaction tax rate")) / 100;
      const stamp = (turnover * nonNegative(Number(values["stamp_percent"] || 0), "Stamp rate")) / 100;
      const taxOnFees = ((brokerage + exchange) * nonNegative(Number(values["tax_on_fees_percent"] || 0), "Tax on fees rate")) / 100;
      return {
        results: [
          { label: "Round-trip turnover", value: roundMoney(turnover), format: "currency" },
          { label: "Brokerage", value: roundMoney(brokerage), format: "currency" },
          { label: "Exchange / other", value: roundMoney(exchange), format: "currency" },
          { label: "Transaction tax", value: roundMoney(transactionTax), format: "currency" },
          { label: "Stamp duty", value: roundMoney(stamp), format: "currency" },
          { label: "Tax on fees", value: roundMoney(taxOnFees), format: "currency" },
          { label: "Estimated total charges", value: roundMoney(brokerage + exchange + transactionTax + stamp + taxOnFees), format: "currency" },
        ],
        disclaimer: "Uses only the percentages you enter. Check your broker's current schedule; this is not an official contract-note calculation.",
      };
    }
    case "leverage": {
      const notional = positive(getNumber(values, "price"), "Price") * positive(getNumber(values, "quantity"), "Quantity") * multiplier;
      const leverage = positive(getNumber(values, "leverage"), "Leverage");
      return { results: [
        { label: "Notional exposure", value: notional, format: "currency" },
        { label: "Initial margin estimate", value: notional / leverage, format: "currency" },
        { label: "Margin / notional", value: 100 / leverage, format: "percent" },
      ], disclaimer: "Margin is an estimate from your leverage input, not a broker requirement." };
    }
    case "compounding": {
      const capital = positive(getNumber(values, "capital"), "Starting capital");
      const rate = getNumber(values, "rate_percent");
      const periods = getNumber(values, "periods");
      if (rate <= -100) throw new Error("Rate must be greater than −100%.");
      if (periods < 0 || !Number.isInteger(periods) || periods > 10000) throw new Error("Periods must be a whole number from 0 to 10,000.");
      const ending = capital * (1 + rate / 100) ** periods;
      if (!Number.isFinite(ending)) throw new Error("These inputs produce a result that is too large.");
      return { results: [
        { label: "Ending capital", value: ending, format: "currency" },
        { label: "Projected change", value: ending - capital, format: "currency" },
      ], disclaimer: "Illustration at a constant rate per period; trading results are not constant or guaranteed." };
    }
    case "profit-target": {
      const entry = positive(getNumber(values, "entry"), "Entry price");
      const stop = positive(getNumber(values, "stop"), "Stop loss");
      const multiple = positive(getNumber(values, "reward_multiple"), "Reward multiple");
      const distance = Math.abs(entry - stop);
      if (distance === 0) throw new Error("Stop loss cannot equal the entry price.");
      return { results: [
        { label: "Target price", value: entry + side * multiple * distance, format: "currency" },
        { label: "Risk per unit", value: distance * multiplier, format: "currency" },
      ] };
    }
    case "trailing-stop": {
      const price = positive(getNumber(values, "price"), "Latest price");
      const distance = positive(getNumber(values, "distance"), "Trail distance");
      const current = values["current_stop"]?.trim() ? positive(getNumber(values, "current_stop"), "Current stop") : null;
      const candidate = side > 0 ? price - distance : price + distance;
      if (candidate <= 0) throw new Error("Trail distance produces a non-positive stop.");
      const next = current == null ? candidate : side > 0 ? Math.max(current, candidate) : Math.min(current, candidate);
      return { results: [
        { label: "Adjusted stop", value: next, format: "currency" },
        { label: "Stop moved", value: current == null || current !== next ? 1 : 0, format: "number" },
      ], disclaimer: "Uses the price you entered; a long stop only rises and a short stop only falls." };
    }
    case "options-pnl": {
      const strike = positive(getNumber(values, "strike"), "Strike");
      const premium = nonNegative(getNumber(values, "premium"), "Premium");
      const underlying = positive(getNumber(values, "underlying"), "Underlying price");
      const quantity = positive(getNumber(values, "quantity"), "Quantity");
      const intrinsic = values["option_type"] === "PE" ? Math.max(strike - underlying, 0) : Math.max(underlying - strike, 0);
      const payoff = side * (intrinsic - premium) * quantity * multiplier;
      return { results: [
        { label: "Expiry intrinsic value", value: intrinsic, format: "currency" },
        { label: "Expiry payoff", value: payoff, format: "currency" },
        ...(side > 0 ? [{ label: "Maximum premium risk", value: premium * quantity * multiplier, format: "currency" as const }] : []),
      ], disclaimer: "Expiry payoff from intrinsic value only; excludes volatility, time value, fees, and early exercise." };
    }
    case "futures-pnl": {
      const entry = positive(getNumber(values, "entry"), "Entry price");
      const exit = positive(getNumber(values, "exit"), "Exit price");
      const quantity = positive(getNumber(values, "quantity"), "Quantity");
      const fees = nonNegative(Number(values["fees"] || 0), "Fees");
      const gross = side * (exit - entry) * quantity * multiplier;
      return { results: [
        { label: "Gross P&L", value: gross, format: "currency" },
        { label: "Net P&L", value: gross - fees, format: "currency" },
      ] };
    }
    case "crypto-liquidation": {
      const entry = positive(getNumber(values, "entry"), "Entry price");
      const leverage = positive(getNumber(values, "leverage"), "Leverage");
      const maintenance = getNumber(values, "maintenance_margin_percent") / 100;
      if (maintenance < 0 || maintenance >= 1) throw new Error("Maintenance margin must be from 0% to less than 100%.");
      const buffer = 1 / leverage - maintenance;
      if (buffer <= 0) throw new Error("These inputs leave no estimated liquidation buffer.");
      const inverse = values["margin_mode"] === "inverse";
      const price = inverse ? (side > 0 ? entry / (1 + buffer) : entry / (1 - buffer)) : entry * (side > 0 ? 1 - buffer : 1 + buffer);
      if (!Number.isFinite(price) || price <= 0) throw new Error("These inputs produce a non-positive estimate.");
      return { results: [{ label: "Liquidation price estimate", value: price, format: "currency" }], disclaimer: "Simplified isolated-margin estimate only. Exchange maintenance tiers, fees, funding, and margin mode can change liquidation price." };
    }
    case "portfolio-risk": {
      const capital = positive(getNumber(values, "capital"), "Capital");
      const openRisk = nonNegative(getNumber(values, "open_risk"), "Open risk");
      return { results: [
        { label: "Open risk", value: openRisk, format: "currency" },
        { label: "Risk / capital", value: (openRisk / capital) * 100, format: "percent" },
      ] };
    }
    case "drawdown": {
      const points = (values["equity_points"] ?? "").split(",").map((part) => Number(part.trim()));
      if (points.length < 2 || points.some((point) => !Number.isFinite(point) || point < 0)) throw new Error("Enter at least two non-negative equity values separated by commas.");
      let peak = points[0] ?? 0;
      let maxDrawdown = 0;
      let maxPercent = 0;
      for (const point of points) {
        peak = Math.max(peak, point);
        const drawdown = peak - point;
        maxDrawdown = Math.max(maxDrawdown, drawdown);
        if (peak > 0) maxPercent = Math.max(maxPercent, (drawdown / peak) * 100);
      }
      return { results: [
        { label: "Maximum drawdown", value: maxDrawdown, format: "currency" },
        { label: "Maximum drawdown %", value: maxPercent, format: "percent" },
      ] };
    }
  }
  throw new Error("Unknown calculator.");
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