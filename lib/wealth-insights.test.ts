import { describe, expect, it } from "vitest";
import { addMonths, contributionMix, monthlyReturns, monthsToTarget, recentMonthlyContribution, returnsByYear } from "./wealth-insights";

const e = (month: string, added: number, value: number, extra = {}) => ({ month, amount_added: added, withdrawal: 0, current_value: value, ...extra });

describe("wealth insights", () => {
  const entries = [
    e("2025-11-01", 10000, 10000, { sip_amount: 10000, lumpsum_amount: 0 }),
    e("2025-12-01", 10000, 22000, { sip_amount: 10000, lumpsum_amount: 0 }),
    e("2026-01-01", 50000, 69300, { sip_amount: 10000, lumpsum_amount: 40000 }),
    e("2026-03-01", 10000, 80000), // gap: no return for March
  ];

  it("takes this month's money out of the monthly return", () => {
    const r = monthlyReturns(entries);
    expect(r.get("2025-12")).toBeCloseTo(10, 5); // 20000 base -> 22000
    expect(r.get("2026-01")).toBeCloseTo(-3.75, 5); // 72000 base -> 69300
    expect(r.has("2026-03")).toBe(false);
  });

  it("groups returns into a year grid with a compounded total", () => {
    const g = returnsByYear(monthlyReturns(entries));
    expect(g.map((y) => y.year)).toEqual(["2026", "2025"]);
    expect(g[1].months[11]).toBeCloseTo(10, 5);
    expect(g[1].total).toBeCloseTo(10, 5);
  });

  it("splits contributions, counting unclassified months as other", () => {
    expect(contributionMix(entries)).toEqual({ sip: 30000, lumpsum: 40000, stp: 0, other: 10000, withdrawn: 0 });
  });

  it("averages recent contributions and projects a target", () => {
    expect(recentMonthlyContribution(entries, 2)).toBe(30000);
    expect(monthsToTarget(100, 0, 0, 50)).toBe(0);
    expect(monthsToTarget(0, 1000, 0, 12000)).toBe(12);
    expect(monthsToTarget(0, 0, 0, 1)).toBeNull();
    expect(addMonths("2026-11", 3)).toBe("2027-02");
    expect(addMonths("2026-12-01", 1)).toBe("2027-01");
  });
});
