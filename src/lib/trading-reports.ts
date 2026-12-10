import { calculateTrade, segmentLabel, summarizeTrades, type JournalRecord, type TradeRecord } from "@/lib/trading";

export type ReportCell = string | number | null;

export interface ReportSheet {
  name: string;
  headers: string[];
  rows: ReportCell[][];
}

export function buildTradingReport(trades: TradeRecord[], journals: JournalRecord[]) {
  const summary = summarizeTrades(trades);
  const tradeLookup = new Map(trades.map((trade) => [trade.id, trade]));
  const monthlyPnl = new Map<string, number>();
  for (const point of summary.dailyPnl) {
    const month = point.date.slice(0, 7);
    monthlyPnl.set(month, (monthlyPnl.get(month) ?? 0) + point.pnl);
  }

  const chargeTotals = new Map<string, { segment: string; broker: string; executions: number; fees: number }>();
  const historyRows = trades.flatMap((trade) => trade.trade_executions.map((execution) => {
    const broker = trade.broker_name || "Unassigned";
    const segment = segmentLabel(trade.segment);
    const key = `${segment}\u0000${broker}`;
    const total = chargeTotals.get(key) ?? { segment, broker, executions: 0, fees: 0 };
    total.executions += 1;
    total.fees += execution.fees;
    chargeTotals.set(key, total);
    return [
      trade.trade_code,
      trade.symbol,
      segment,
      trade.side,
      trade.status,
      execution.kind,
      execution.executed_at,
      execution.quantity,
      execution.price,
      execution.fees,
      execution.exit_reason ?? "",
      broker,
      trade.strategy ?? "",
    ];
  }));

  const tradeSummaryRows = trades.map((trade) => {
    const calculation = calculateTrade(trade);
    return [
      trade.trade_code,
      trade.symbol,
      segmentLabel(trade.segment),
      trade.side,
      trade.status,
      trade.entry_at,
      calculation.openQuantity,
      calculation.averageEntry,
      calculation.realizedPnl,
      trade.strategy ?? "",
      trade.broker_name ?? "",
    ];
  });

  return {
    summary,
    sheets: [
      {
        name: "Portfolio summary",
        headers: ["Metric", "Value"],
        rows: [
          ["Total trades", summary.tradeCount],
          ["Open trades", summary.openCount],
          ["Closed trades", summary.closedCount],
          ["Realized P&L", summary.realizedPnl],
          ["Gross profit", summary.grossProfit],
          ["Gross loss", summary.grossLoss],
          ["Win rate (%)", summary.winRate],
          ["Profit factor", summary.profitFactor],
          ["Expectancy", summary.expectancy],
          ["Average winning trade", summary.averageWin],
          ["Average losing trade", summary.averageLoss],
          ["Maximum drawdown", summary.maxDrawdown],
        ],
      },
      {
        name: "Trade summary",
        headers: ["Trade ID", "Symbol", "Segment", "Side", "Status", "Opened at", "Open quantity", "Average entry", "Realized P&L", "Strategy", "Broker"],
        rows: tradeSummaryRows,
      },
      {
        name: "Trade history",
        headers: ["Trade ID", "Symbol", "Segment", "Side", "Status", "Fill type", "Executed at (UTC)", "Quantity", "Price", "Fees", "Exit reason", "Broker", "Strategy"],
        rows: historyRows,
      },
      {
        name: "Daily P&L",
        headers: ["Date (UTC)", "Realized P&L"],
        rows: summary.dailyPnl.map((point) => [point.date, point.pnl]),
      },
      {
        name: "Monthly P&L",
        headers: ["Month (UTC)", "Realized P&L"],
        rows: [...monthlyPnl.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, pnl]) => [month, Math.round((pnl + Number.EPSILON) * 100) / 100]),
      },
      {
        name: "Charges breakdown",
        headers: ["Segment", "Broker", "Executions", "Recorded fees"],
        rows: [...chargeTotals.values()].map(({ segment, broker, executions, fees }) => [segment, broker, executions, Math.round((fees + Number.EPSILON) * 100) / 100]),
      },
      {
        name: "Trading journal",
        headers: ["Created at (UTC)", "Trade ID", "Symbol", "Entry reasoning", "Strategy notes", "Market conditions", "Timeframe", "Setup quality", "Emotional state", "Lessons", "Tags"],
        rows: journals.map((journal) => {
          const trade = journal.trade_id ? tradeLookup.get(journal.trade_id) : undefined;
          return [
            journal.created_at,
            trade?.trade_code ?? "",
            trade?.symbol ?? "",
            journal.entry_reasoning ?? "",
            journal.strategy_note ?? "",
            journal.market_conditions ?? "",
            journal.timeframe ?? "",
            journal.setup_quality ?? null,
            journal.emotional_state ?? "",
            journal.lessons ?? "",
            journal.tags ?? "",
          ];
        }),
      },
    ] satisfies ReportSheet[],
  };
}

export function csvFromSheet(sheet: ReportSheet) {
  return [sheet.headers, ...sheet.rows]
    .map((row) => row.map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`).join(","))
    .join("\r\n");
}

export function escapeReportHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}