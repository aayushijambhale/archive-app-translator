import { describe, expect, it } from "vitest";
import { calculateAdvanced, calculatePositionSize, calculateTrade, type TradeRecord } from "@/lib/trading";

const trade: TradeRecord = {
  id: "trade-1",
  trade_code: "TB-1",
  segment: "equity_cash",
  symbol: "TEST",
  exchange: "",
  side: "buy",
  product: "delivery",
  status: "partially_closed",
  lot_size: 1,
  contract_multiplier: 1,
  entry_at: "2026-01-01T09:00:00.000Z",
  created_at: "2026-01-01T09:00:00.000Z",
  trade_executions: [
    { id: "entry-1", kind: "entry", quantity: 10, price: 100, fees: 10, executed_at: "2026-01-01T09:00:00.000Z" },
    { id: "exit-1", kind: "exit", quantity: 4, price: 110, fees: 4, executed_at: "2026-01-02T09:00:00.000Z" },
  ],
};

describe("trading calculations", () => {
  it("floors a suggested position to a valid lot size", () => {
    expect(calculatePositionSize(100_000, 1, 100, 98, 2, 5)).toMatchObject({
      riskAmount: 1_000,
      riskPerUnit: 4,
      quantity: 250,
      lots: 50,
    });
  });

  it("allocates entry and exit fees proportionally across a partial FIFO exit", () => {
    expect(calculateTrade(trade)).toMatchObject({
      openQuantity: 6,
      averageEntry: 100,
      realizedPnl: 32,
    });
  });

  it("matches multiple entry fills in FIFO order", () => {
    const multipleEntries: TradeRecord = {
      ...trade,
      trade_executions: [
        { id: "entry-1", kind: "entry", quantity: 2, price: 100, fees: 2, executed_at: "2026-01-01T09:00:00.000Z" },
        { id: "entry-2", kind: "entry", quantity: 2, price: 110, fees: 4, executed_at: "2026-01-01T10:00:00.000Z" },
        { id: "exit-1", kind: "exit", quantity: 3, price: 120, fees: 6, executed_at: "2026-01-01T11:00:00.000Z" },
      ],
    };
    expect(calculateTrade(multipleEntries)).toMatchObject({ openQuantity: 1, averageEntry: 110, realizedPnl: 40 });
  });

  it("estimates charges only from explicitly entered fee rates", () => {
    const result = calculateAdvanced("fees-estimate", {
      entry: "100",
      exit: "110",
      quantity: "2",
      multiplier: "1.5",
      brokerage_percent: "0.1",
      exchange_percent: "0.02",
      transaction_tax_percent: "0.01",
      stamp_percent: "0.003",
      tax_on_fees_percent: "18",
    });
    expect(result.results.find((item) => item.label === "Estimated total charges")?.value).toBeCloseTo(0.97, 2);
  });
});