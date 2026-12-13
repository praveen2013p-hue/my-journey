/**
 * Goal-planning maths for the Financial Plan tab: future value with
 * inflation, required monthly SIP, SIP/lumpsum growth and a retirement
 * corpus estimate. Pure functions, monthly compounding of an annual rate
 * (r/12), the convention Indian SIP calculators use. These are planning
 * estimates from the user's own assumptions, not advice.
 */

import { trimZeros } from "../format-compact-inr";

/** Cost of something in `years`, given today's price and yearly inflation (%). */
export function inflate(todayAmount: number, inflationPct: number, years: number): number {
  return todayAmount * Math.pow(1 + inflationPct / 100, Math.max(0, years));
}

/** Value after `months` of investing `monthly` at the start of each month. */
export function sipFutureValue(monthly: number, annualReturnPct: number, months: number): number {
  if (months <= 0) return 0;
  const r = annualReturnPct / 100 / 12;
  if (r === 0) return monthly * months;
  return monthly * ((Math.pow(1 + r, months) - 1) / r) * (1 + r);
}

export function lumpsumFutureValue(amount: number, annualReturnPct: number, months: number): number {
  return amount * Math.pow(1 + annualReturnPct / 100 / 12, Math.max(0, months));
}

/** Monthly SIP needed so `saved` + SIP reaches `target` in `months`. 0 when already covered. */
export function requiredMonthlySip(target: number, saved: number, annualReturnPct: number, months: number): number {
  if (months <= 0) return Math.max(0, target - saved);
  const gap = target - lumpsumFutureValue(saved, annualReturnPct, months);
  if (gap <= 0) return 0;
  const perRupee = sipFutureValue(1, annualReturnPct, months);
  return gap / perRupee;
}

/** Whole months from today to a yyyy-mm-dd date (0 if in the past). */
export function monthsUntil(todayIso: string, targetIso: string): number {
  const [ty, tm, td] = todayIso.split("-").map(Number);
  const [gy, gm, gd] = targetIso.split("-").map(Number);
  const months = (gy - ty) * 12 + (gm - tm) - (gd < td ? 1 : 0);
  return Math.max(0, months);
}

export type GoalHealth = "done" | "on_track" | "needs_attention" | "off_track" | "no_date" | "just_started";

/**
 * on_track: what's saved is at least 90% of where a straight-line path
 * from the goal's start to its date would be today; a simpler, honest
 * signal than pretending to know future SIPs.
 */
export function goalHealth(opts: {
  target: number;
  saved: number;
  achieved: boolean;
  createdIso: string;
  todayIso: string;
  targetIso: string | null;
}): GoalHealth {
  const { target, saved, achieved, createdIso, todayIso, targetIso } = opts;
  if (achieved || (target > 0 && saved >= target)) return "done";
  if (!targetIso) return "no_date";
  const start = Date.parse(createdIso.slice(0, 10));
  const end = Date.parse(targetIso);
  const now = Date.parse(todayIso);
  if (now >= end) return "off_track";
  // Too new to judge pace fairly: the first month only shows the SIP needed.
  if (now - start < 30 * 86_400_000) return "just_started";
  const elapsed = end > start ? Math.min(1, Math.max(0, (now - start) / (end - start))) : 0;
  const expected = target * elapsed;
  const ratio = expected > 0 ? saved / expected : saved > 0 ? 1 : 0.95;
  if (ratio >= 0.9) return "on_track";
  if (ratio >= 0.6) return "needs_attention";
  return "off_track";
}

export interface RetirementInput {
  currentAge: number;
  retireAge: number;
  lifeExpectancy: number;
  monthlyExpenseToday: number;
  inflationPct: number;
  returnBeforePct: number;
  returnAfterPct: number;
  savedSoFar: number;
}

export interface RetirementResult {
  monthlyExpenseAtRetirement: number;
  corpusNeeded: number;
  savedGrown: number;
  monthlySipNeeded: number;
}

/**
 * Corpus = present value, at retirement, of an inflation-rising monthly
 * expense paid for (lifeExpectancy - retireAge) years, discounted at the
 * post-retirement return (growing annuity, monthly steps).
 */
export function retirementPlan(i: RetirementInput): RetirementResult {
  const yearsToRetire = Math.max(0, i.retireAge - i.currentAge);
  const monthsToRetire = yearsToRetire * 12;
  const monthsInRetirement = Math.max(0, i.lifeExpectancy - i.retireAge) * 12;
  const expenseAtRetirement = inflate(i.monthlyExpenseToday, i.inflationPct, yearsToRetire);
  const r = i.returnAfterPct / 100 / 12;
  const g = Math.pow(1 + i.inflationPct / 100, 1 / 12) - 1;
  let corpus: number;
  if (Math.abs(r - g) < 1e-9) corpus = expenseAtRetirement * monthsInRetirement;
  else corpus = expenseAtRetirement * ((1 - Math.pow((1 + g) / (1 + r), monthsInRetirement)) / (r - g)) * (1 + r);
  const savedGrown = lumpsumFutureValue(i.savedSoFar, i.returnBeforePct, monthsToRetire);
  return {
    monthlyExpenseAtRetirement: expenseAtRetirement,
    corpusNeeded: corpus,
    savedGrown,
    monthlySipNeeded: requiredMonthlySip(corpus, i.savedSoFar, i.returnBeforePct, monthsToRetire),
  };
}

/** Indian-style short money: ₹12.5 L, ₹3.2 Cr. */
export function shortRupees(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (a >= 1e7) return `${sign}₹${trimZeros((a / 1e7).toFixed(a >= 1e9 ? 0 : 2))} Cr`;
  if (a >= 1e5) return `${sign}₹${trimZeros((a / 1e5).toFixed(2))} L`;
  return `${sign}₹${Math.round(a).toLocaleString("en-IN")}`;
}
