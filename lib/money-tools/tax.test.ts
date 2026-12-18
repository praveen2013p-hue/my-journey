import { describe, expect, it } from "vitest";
import type { ClosedLot } from "../fifo";
import { buildTaxSummary, fyLabel, fyStartOf, mfGainShare } from "./tax";

function lot(sellDate: string, pnlAbs: number, holdingDays: number, symbol = "ABC"): ClosedLot {
  return {
    buyExecutionId: "b", sellExecutionId: "s", symbol, buyDate: "2025-01-01", sellDate, qty: 1, buyPrice: 100,
    sellPrice: 100 + pnlAbs, fees: 10, pnlAbs, pnlPct: pnlAbs, holdingDays, rMultiple: null, strategyTagId: null, stopLoss: null, alertId: null,
  };
}

describe("financial year", () => {
  it("rolls over on 1 April", () => {
    expect(fyStartOf("2026-03-31")).toBe(2025);
    expect(fyStartOf("2026-04-01")).toBe(2026);
    expect(fyLabel(2025)).toBe("FY 2025-26");
  });
});

describe("buildTaxSummary", () => {
  it("splits intraday, short and long term", () => {
    const [y] = buildTaxSummary([lot("2026-05-01", 500, 0), lot("2026-05-02", 1000, 30), lot("2026-06-01", 200000, 400)], [], []);
    expect(y.india.intraday).toBe(500);
    expect(y.india.stcg).toBe(1000);
    expect(y.india.ltcg).toBe(200000);
    expect(y.exemptionUsed).toBe(125000);
    expect(y.taxableLtcg).toBe(75000);
    expect(y.estTax).toBeCloseTo((1000 * 0.2 + 75000 * 0.125) * 1.04, 2);
  });

  it("sets a short-term loss off against long-term gains, not the reverse", () => {
    const [a] = buildTaxSummary([lot("2026-05-01", -50000, 10), lot("2026-05-02", 150000, 500)], [], []);
    expect(a.taxableStcg).toBe(0);
    expect(a.netLtcg).toBe(100000);
    const [b] = buildTaxSummary([lot("2026-05-01", 40000, 10), lot("2026-05-02", -30000, 500)], [], []);
    expect(b.taxableStcg).toBe(40000);
    expect(b.netLtcg).toBe(-30000);
  });

  it("keeps US gains in dollars and groups years newest first", () => {
    const years = buildTaxSummary([lot("2025-05-01", 10, 5)], [lot("2026-05-01", 300, 100), lot("2026-06-01", 900, 800)], []);
    expect(years.map((y) => y.fyStart)).toEqual([2026, 2025]);
    expect(years[0].us).toEqual({ trades: 2, short: 300, long: 900 });
  });

  it("estimates the profit part of a fund withdrawal", () => {
    const m = { month: "2026-07-01", withdrawal: 100000, current_value: 900000, cumulativeInvested: 400000 };
    expect(mfGainShare(m)).toBeCloseTo(0.5, 5); // value before 1,000,000, invested before 500,000
    const [y] = buildTaxSummary([], [], [m]);
    expect(y.mf.estGain).toBeCloseTo(50000, 2);
  });
});
