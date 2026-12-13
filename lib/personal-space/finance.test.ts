import { describe, expect, it } from "vitest";
import {
  goalHealth,
  inflate,
  lumpsumFutureValue,
  monthsUntil,
  requiredMonthlySip,
  retirementPlan,
  shortRupees,
  sipFutureValue,
} from "./finance";

describe("finance maths", () => {
  it("inflates a price yearly", () => {
    expect(inflate(100_000, 6, 10)).toBeCloseTo(179_084.77, 1);
    expect(inflate(100_000, 6, -3)).toBe(100_000);
  });

  it("grows a SIP paid at the start of each month (standard Indian SIP formula)", () => {
    // ₹10,000/month, 12% a year, 10 years -> about ₹23.23 L
    expect(sipFutureValue(10_000, 12, 120)).toBeCloseTo(2_323_390.76, 0);
    expect(sipFutureValue(10_000, 0, 12)).toBe(120_000);
    expect(sipFutureValue(10_000, 12, 0)).toBe(0);
  });

  it("finds the SIP that exactly reaches a target", () => {
    const sip = requiredMonthlySip(5_000_000, 500_000, 12, 120);
    const reached = lumpsumFutureValue(500_000, 12, 120) + sipFutureValue(sip, 12, 120);
    expect(reached).toBeCloseTo(5_000_000, 2);
    expect(requiredMonthlySip(100, 1_000, 10, 12)).toBe(0);
  });

  it("counts whole months to a date", () => {
    expect(monthsUntil("2026-12-13", "2027-12-13")).toBe(12);
    expect(monthsUntil("2026-12-13", "2027-12-12")).toBe(11);
    expect(monthsUntil("2026-12-13", "2025-01-01")).toBe(0);
  });

  it("retirement corpus equals the sum of payments when return matches inflation", () => {
    const monthlyInflation = (Math.pow(1.06, 1 / 12) - 1) * 12 * 100;
    const plan = retirementPlan({
      currentAge: 60,
      retireAge: 60,
      lifeExpectancy: 61,
      monthlyExpenseToday: 50_000,
      inflationPct: 6,
      returnBeforePct: 10,
      returnAfterPct: monthlyInflation,
      savedSoFar: 0,
    });
    expect(plan.corpusNeeded).toBeCloseTo(600_000, 0);
  });

  it("retirement corpus is the present value of a rising monthly expense", () => {
    const plan = retirementPlan({
      currentAge: 40,
      retireAge: 60,
      lifeExpectancy: 85,
      monthlyExpenseToday: 50_000,
      inflationPct: 6,
      returnBeforePct: 12,
      returnAfterPct: 8,
      savedSoFar: 1_000_000,
    });
    expect(plan.monthlyExpenseAtRetirement).toBeCloseTo(inflate(50_000, 6, 20), 6);
    // Brute-force the same present value month by month.
    const r = 0.08 / 12;
    const g = Math.pow(1.06, 1 / 12) - 1;
    let pv = 0;
    for (let k = 0; k < 25 * 12; k++) pv += (plan.monthlyExpenseAtRetirement * Math.pow(1 + g, k)) / Math.pow(1 + r, k);
    expect(plan.corpusNeeded).toBeCloseTo(pv, 0);
    expect(plan.savedGrown + sipFutureValue(plan.monthlySipNeeded, 12, 240)).toBeCloseTo(plan.corpusNeeded, 0);
  });

  it("judges goal pace against a straight line", () => {
    const base = { target: 1_200_000, achieved: false, createdIso: "2026-01-01", todayIso: "2026-07-02", targetIso: "2027-01-01" };
    expect(goalHealth({ ...base, saved: 600_000 })).toBe("on_track");
    expect(goalHealth({ ...base, saved: 400_000 })).toBe("needs_attention");
    expect(goalHealth({ ...base, saved: 100_000 })).toBe("off_track");
    expect(goalHealth({ ...base, saved: 1_200_000 })).toBe("done");
    expect(goalHealth({ ...base, saved: 0, targetIso: null })).toBe("no_date");
  });

  it("writes short rupees without eating whole-number zeros", () => {
    expect(shortRupees(1_000_000_000)).toBe("₹100 Cr");
    expect(shortRupees(2_000_000_000)).toBe("₹200 Cr");
    expect(shortRupees(125_000_000)).toBe("₹12.5 Cr");
    expect(shortRupees(1_000_000)).toBe("₹10 L");
    expect(shortRupees(-1_250_000)).toBe("-₹12.5 L");
    expect(shortRupees(95_000)).toBe("₹95,000");
  });
});
