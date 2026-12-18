import { describe, expect, it } from "vitest";
import type { ClosedLot } from "./fifo";
import { buildTradeInsights } from "./trade-insights";

function lot(sellDate: string, pnlPct: number, extra: Partial<ClosedLot> = {}): ClosedLot {
  return {
    buyExecutionId: "b", sellExecutionId: "s", symbol: "X", buyDate: "2026-01-01", sellDate, qty: 1,
    buyPrice: 100, sellPrice: 100 + pnlPct, fees: 0, pnlAbs: pnlPct, pnlPct, holdingDays: 5,
    rMultiple: null, strategyTagId: null, stopLoss: null, alertId: null, ...extra,
  };
}
const fmt = (n: number) => `${n}`;

describe("buildTradeInsights", () => {
  it("is empty-safe", () => {
    const i = buildTradeInsights([], {}, fmt);
    expect(i.trades).toBe(0);
    expect(i.bestSetup).toBeNull();
    expect(i.months).toEqual([]);
  });

  it("ranks setups only with enough trades and finds streaks", () => {
    const lots = [
      ...[10, 8, 12].map((p, k) => lot(`2026-01-0${k + 1}`, p, { strategyTagId: "a" })),
      ...[-5, -6, -4].map((p, k) => lot(`2026-02-0${k + 1}`, p, { strategyTagId: "b" })),
      lot("2026-03-01", 50, { strategyTagId: "c" }),
    ];
    const i = buildTradeInsights(lots, { a: "Breakout", b: "Pullback", c: "Gap" }, fmt);
    expect(i.bestSetup?.name).toBe("Breakout");
    expect(i.worstSetup?.name).toBe("Pullback");
    expect(i.longestWin).toBe(3);
    expect(i.longestLoss).toBe(3);
    expect(i.currentStreak).toBe(1);
    expect(i.months.map((m) => m.month)).toEqual(["2026-01", "2026-02", "2026-03"]);
  });

  it("flags trades that lost more than the stop", () => {
    const lots = [-10, -10, -2].map((p, k) => lot(`2026-01-0${k + 1}`, p, { stopLoss: 95 }));
    const i = buildTradeInsights(lots, {}, fmt);
    expect(i.risk.withStop).toBe(3);
    expect(i.risk.overStop).toBe(2);
    expect(i.risk.avgRiskPct).toBeCloseTo(5);
  });
});
