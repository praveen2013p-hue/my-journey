import { describe, expect, it } from "vitest";
import { monteCarlo, perpetualSwp, requiredSipForSwp, runPlan, swpCalculator, type PlanInput } from "./mf-swp";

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

describe("swpCalculator (Withdrawal tab)", () => {
  const input = { corpus: 1e7, monthly: 50000, returnPct: 10, years: 20, inflationPct: 6, stepUp: false };

  it("matches runPlan for a flat withdrawal", () => {
    const r = swpCalculator(input);
    const p = runPlan({ ...base, swpYears: 20 });
    expect(r.endValue).toBeCloseTo(p.endValue, 6);
    expect(r.totalWithdrawn).toBeCloseTo(50000 * 240, 6);
    expect(r.rows).toHaveLength(20);
  });

  it("final value in today's money divides by (1 + inflation)^years", () => {
    const r = swpCalculator(input);
    expect(r.finalToday).toBeCloseTo(r.endValue / Math.pow(1.06, 20), 6);
    expect(r.rows[0].closingToday).toBeCloseTo(r.rows[0].closing / 1.06, 6);
  });

  it("a flat ₹50k in year 20 buys what ₹50k / 1.06^19 buys today", () => {
    const r = swpCalculator(input);
    expect(r.lastMonthly).toBe(50000);
    expect(r.lastMonthlyToday).toBeCloseTo(50000 / Math.pow(1.06, 19), 4);
    expect(r.totalWithdrawnToday).toBeLessThan(r.totalWithdrawn);
  });

  it("inflation step-up keeps the withdrawal's buying power flat", () => {
    const r = swpCalculator({ ...input, stepUp: true });
    expect(r.lastMonthly).toBeCloseTo(50000 * Math.pow(1.06, 19), 4);
    expect(r.lastMonthlyToday).toBeCloseTo(50000, 4);
    expect(r.totalWithdrawnToday).toBeCloseTo(50000 * 240, 2);
    expect(r.endValue).toBeLessThan(swpCalculator(input).endValue);
  });

  it("zero inflation means today's money equals the plain number", () => {
    const r = swpCalculator({ ...input, inflationPct: 0 });
    expect(r.finalToday).toBeCloseTo(r.endValue, 6);
    expect(r.totalWithdrawnToday).toBeCloseTo(r.totalWithdrawn, 6);
  });

  it("when the money runs out, the last monthly is from the last year paid", () => {
    const r = swpCalculator({ ...input, corpus: 1e6, returnPct: 0, years: 5 });
    expect(r.depletedAfterMonths).toBe(20);
    expect(r.endValue).toBeCloseTo(0, 6);
    expect(r.lastMonthly).toBe(50000);
    expect(r.lastMonthlyToday).toBeCloseTo(50000 / 1.06, 4);
  });
});
