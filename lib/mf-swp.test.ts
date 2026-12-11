import { describe, expect, it } from "vitest";
import {
  MF_TAX,
  maxSwpForYears,
  monteCarlo,
  perpetualSwp,
  requiredSipForSwp,
  runPlan,
  swpTaxForYear,
  taxFreeMonthlySwp,
  unitize,
  type PlanInput,
} from "./mf-swp";

const rec = (month: string, amount_added: number, current_value: number, withdrawal = 0) => ({ month, amount_added, current_value, withdrawal });

describe("unitize", () => {
  it("units x NAV equals the latest value", () => {
    const u = unitize([rec("2024-01-01", 10000, 10500), rec("2024-02-01", 10000, 21000), rec("2024-03-01", 10000, 30000, 2000)]);
    const units = u.lots.reduce((s, l) => s + l.units, 0);
    expect(units * u.nav).toBeCloseTo(30000, 6);
  });

  it("withdrawals sell the oldest units first", () => {
    const u = unitize([rec("2024-01-01", 10000, 10000), rec("2024-02-01", 10000, 15000, 5000)]);
    // Jan lot partly sold (5000 of 10000 at NAV 10), Feb lot untouched.
    expect(u.lots).toHaveLength(2);
    expect(u.lots[0].month).toBe("2024-01-01");
    expect(u.lots[0].units).toBeCloseTo(500, 6);
    expect(u.costHeld).toBeCloseTo(15000, 6);
  });

  it("handles a flat portfolio (no growth) at NAV 10", () => {
    const u = unitize([rec("2024-01-01", 5000, 5000), rec("2024-02-01", 5000, 10000)]);
    expect(u.nav).toBeCloseTo(10, 9);
  });
});

describe("swpTaxForYear", () => {
  // 2,00,000 invested 3 years ago, now worth 4,00,000 (all long-term).
  const old = unitize([rec("2022-01-01", 200000, 200000), rec("2025-01-01", 0, 400000)]);

  it("long-term equity gains under ₹1.25 L a year are tax-free", () => {
    const t = swpTaxForYear({ unitized: old, monthly: 10000, returnPct: 0, slabPct: 30 });
    expect(t.withdrawn).toBeCloseTo(120000, 3);
    expect(t.principal).toBeCloseTo(60000, 3); // half of every rupee is cost
    expect(t.equityLong).toBeCloseTo(60000, 3);
    expect(t.tax).toBe(0);
  });

  it("taxes long-term equity gains above ₹1.25 L at 12.5% + 4% cess", () => {
    const t = swpTaxForYear({ unitized: old, monthly: 30000, returnPct: 0, slabPct: 30 });
    // 3,60,000 out, 1,80,000 gain, 55,000 above the exemption.
    expect(t.equityLong).toBeCloseTo(180000, 3);
    expect(t.tax).toBeCloseTo((180000 - MF_TAX.equityLtcgExemption) * 0.125 * 1.04, 3);
  });

  it("taxes short-term equity gains at 20%", () => {
    const fresh = unitize([rec("2025-06-01", 100000, 100000), rec("2025-07-01", 0, 120000)]);
    const t = swpTaxForYear({ unitized: fresh, monthly: 6000, returnPct: 0, slabPct: 30, months: 1 });
    expect(t.equityShort).toBeCloseTo(1000, 3);
    expect(t.tax).toBeCloseTo(1000 * 0.2 * 1.04, 3);
  });

  it("taxes debt gains at the slab", () => {
    const t = swpTaxForYear({ unitized: old, monthly: 10000, returnPct: 0, slabPct: 30, mix: { equity: 0, debt: 1, other: 0 } });
    expect(t.tax).toBeCloseTo(60000 * 0.3 * 1.04, 3);
  });

  it("finds the tax-free monthly SWP", () => {
    const free = taxFreeMonthlySwp({ unitized: old, returnPct: 0, slabPct: 30, cap: 40000 });
    // gain is half of each withdrawal: 12 x m x 0.5 = 1,25,000 -> m ≈ 20,833
    expect(free).toBeGreaterThan(20000);
    expect(free).toBeLessThanOrEqual(20900);
  });
});

const base: PlanInput = { corpus: 1e7, sip: 0, sipStepUpPct: 0, growYears: 0, swpMonthly: 50000, swpStepUpPct: 0, swpYears: 30, returnPct: 10, swpReturnPct: 10 };

describe("runPlan", () => {
  it("with no return and no step-up, ₹1 Cr pays ₹50k a month for 200 months", () => {
    const r = runPlan({ ...base, returnPct: 0, swpReturnPct: 0 });
    expect(r.depletedAfterMonths).toBe(200);
  });

  it("grows with a SIP before the SWP starts", () => {
    const r = runPlan({ ...base, corpus: 0, sip: 10000, growYears: 1, swpYears: 0, returnPct: 0 });
    expect(r.endValue).toBeCloseTo(120000, 6);
    expect(r.points.at(-1)?.putIn).toBeCloseTo(120000, 6);
  });

  it("a 6% SWP on a 10% return never runs out in 30 years", () => {
    expect(runPlan(base).depletedAfterMonths).toBeNull();
  });
});

describe("solvers", () => {
  it("maxSwpForYears matches the annuity formula with no growth", () => {
    expect(maxSwpForYears(1.2e6, 0, 0, 10)).toBeCloseTo(10000, 0);
  });

  it("perpetual SWP keeps buying power: zero when return <= inflation", () => {
    expect(perpetualSwp(1e7, 6, 6)).toBe(0);
    const w = perpetualSwp(1e7, 10, 6);
    // roughly (10% - 6%) of the corpus a year
    expect(w * 12).toBeGreaterThan(3.3e5);
    expect(w * 12).toBeLessThan(4.2e5);
  });

  it("requiredSipForSwp is 0 when today's money already lasts", () => {
    expect(requiredSipForSwp(base)).toBe(0);
    const need = requiredSipForSwp({ ...base, corpus: 0, growYears: 10, sip: 0, swpMonthly: 50000, swpYears: 20 });
    expect(need).toBeGreaterThan(0);
  });
});

describe("monteCarlo", () => {
  it("is repeatable and shows lower odds for a bigger SWP", () => {
    const a = monteCarlo(base, 16, 200);
    const b = monteCarlo(base, 16, 200);
    expect(a.successPct).toBe(b.successPct);
    const big = monteCarlo({ ...base, swpMonthly: 120000 }, 16, 200);
    expect(big.successPct).toBeLessThan(a.successPct);
    expect(a.bands[0].p50).toBeCloseTo(1e7, 0);
  });
});
