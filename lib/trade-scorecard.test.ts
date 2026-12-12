import { describe, expect, it } from "vitest";
import type { ClosedLot } from "./fifo";
import { buildTradeScorecard } from "./trade-scorecard";

function lot(sellDate: string, pnlAbs: number, pnlPct: number, holdingDays = 5): ClosedLot {
  return {
    buyExecutionId: "b",
    sellExecutionId: "s",
    symbol: "X",
    buyDate: "2026-01-01",
    sellDate,
    qty: 1,
    buyPrice: 100,
    sellPrice: 100 + pnlAbs,
    fees: 0,
    pnlAbs,
    pnlPct,
    holdingDays,
    rMultiple: null,
    strategyTagId: null,
    stopLoss: null,
  } as ClosedLot;
}

describe("buildTradeScorecard", () => {
  it("is empty-safe", () => {
    const s = buildTradeScorecard([]);
    expect(s.trades).toBe(0);
    expect(s.avgReturnPct).toBeNull();
    expect(s.avgHoldDays).toBeNull();
    expect(s.profitFactor).toBeNull();
    expect(s.streak).toBe(0);
    expect(s.curve).toEqual([]);
  });

  it("computes average return and days held, averages, profit factor and the equity curve in sell-date order", () => {
    const s = buildTradeScorecard([
      lot("2026-03-01", -50, -5, 3),
      lot("2026-01-01", 200, 20, 10),
      lot("2026-02-01", 100, 10, 6),
    ]);
    expect(s.trades).toBe(3);
    expect(s.avgReturnPct).toBeCloseTo(8.33, 2);
    expect(s.avgHoldDays).toBeCloseTo(6.33, 2);
    expect(s.avgWinPct).toBe(15);
    expect(s.avgLossPct).toBe(-5);
    expect(s.profitFactor).toBe(6);
    expect(s.expectancyAbs).toBeCloseTo(83.33, 1);
    expect(s.avgHoldWinDays).toBe(8);
    expect(s.best?.pnlAbs).toBe(200);
    expect(s.worst?.pnlAbs).toBe(-50);
    expect(s.curve.map((p) => p.value)).toEqual([200, 300, 250]);
    expect(s.streak).toBe(-1);
  });

  it("counts a winning streak from the latest trade back", () => {
    const s = buildTradeScorecard([lot("2026-01-01", -1, -1), lot("2026-01-02", 5, 5), lot("2026-01-03", 5, 5)]);
    expect(s.streak).toBe(2);
    expect(s.profitFactor).toBe(10);
  });
});
