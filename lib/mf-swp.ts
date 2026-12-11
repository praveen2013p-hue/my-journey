/**
 * Mutual fund withdrawal (SWP) and planner maths (DECISIONS.md, "Mutual
 * Funds redesign"). Pure functions, no React, so every number on the
 * Withdrawal and Planner tabs is unit-tested.
 *
 * - `unitize`: turns the month-by-month record (one portfolio total a
 *   month) into a synthetic NAV and FIFO "lots", so a withdrawal can be
 *   split into short- and long-term gains the way the tax rules do it.
 * - `swpTaxForYear`: tax on the next 12 months of an SWP (FIFO).
 * - `runPlan`: grow with a SIP, then withdraw with an SWP, month by month.
 * - solvers: the most you can withdraw for a horizon / for ever.
 * - `monteCarlo`: sequence-of-returns risk with random yearly returns.
 *
 * All of it is an estimate from assumptions the user picks.
 */

// ---------------------------------------------------------------------------
// Tax rules (verified Dec 2026: Budget 2026 left mutual fund tax unchanged;
// the Income-tax Act 2025, in force from 1 Apr 2026, renumbers sections but
// keeps these rates).
// ---------------------------------------------------------------------------

export const MF_TAX = {
  /** Equity-oriented funds (65%+ Indian equity): held 12 months or less. */
  equityStcgPct: 20,
  /** Equity-oriented funds held more than 12 months, above the yearly exemption. */
  equityLtcgPct: 12.5,
  /** Equity LTCG that is tax-free every financial year. */
  equityLtcgExemption: 125_000,
  equityLongAfterMonths: 12,
  /** Other funds (international, gold, 35-65% equity hybrids): long-term after 24 months at 12.5%, short-term at slab. */
  otherLtcgPct: 12.5,
  otherLongAfterMonths: 24,
  /** Health and education cess on the tax. Surcharge (capped at 15% on these gains) is left out. */
  cessPct: 4,
  source: "Income-tax rules as of FY 2026-27 (unchanged by Budget 2026)",
} as const;

/** How a fund is taxed. Debt = bought after 1 Apr 2023 (or 65%+ in debt): slab rate whatever the holding period. */
export type TaxClass = "equity" | "debt" | "other";

export interface TaxMix {
  equity: number;
  debt: number;
  other: number;
}

export const ALL_EQUITY: TaxMix = { equity: 1, debt: 0, other: 0 };

export function normaliseMix(mix: TaxMix): TaxMix {
  const t = Math.max(0, mix.equity) + Math.max(0, mix.debt) + Math.max(0, mix.other);
  if (t <= 0) return ALL_EQUITY;
  return { equity: Math.max(0, mix.equity) / t, debt: Math.max(0, mix.debt) / t, other: Math.max(0, mix.other) / t };
}

// ---------------------------------------------------------------------------
// Synthetic NAV + FIFO lots from the monthly record
// ---------------------------------------------------------------------------

export interface MonthlyRecord {
  month: string; // yyyy-mm-01
  amount_added: number;
  withdrawal: number;
  current_value: number;
}

export interface Lot {
  /** Month the money went in, "yyyy-mm-01". */
  month: string;
  units: number;
  /** Synthetic NAV it was bought at. */
  nav: number;
}

export interface Unitized {
  lots: Lot[];
  /** Latest synthetic NAV (units x nav = latest value). */
  nav: number;
  latestMonth: string | null;
  /** Total cost of the units still held. */
  costHeld: number;
}

const START_NAV = 10;

/**
 * Money is assumed to go in (or come out) at the start of a month and the
 * value is read at the end of it. Each month's growth factor is
 * value / (last value + added - withdrawn); the synthetic NAV moves by that
 * factor, so units x NAV always equals the recorded value. Withdrawals and
 * negative "added" corrections sell the oldest units first (FIFO), like
 * the tax rules.
 */
export function unitize(records: MonthlyRecord[]): Unitized {
  const sorted = [...records].sort((a, b) => (a.month < b.month ? -1 : 1));
  const lots: Lot[] = [];
  let nav = START_NAV;
  let prevValue = 0;
  const sell = (units: number) => {
    let left = units;
    while (left > 1e-12 && lots.length) {
      const lot = lots[0];
      if (lot.units <= left) {
        left -= lot.units;
        lots.shift();
      } else {
        lot.units -= left;
        left = 0;
      }
    }
  };
  for (const r of sorted) {
    const added = r.amount_added;
    const out = r.withdrawal + (added < 0 ? -added : 0);
    if (added > 0) lots.push({ month: r.month, units: added / nav, nav });
    if (out > 0) sell(out / nav);
    const base = prevValue + Math.max(0, added) - out;
    const growth = base > 0 && r.current_value >= 0 ? r.current_value / base : 1;
    const heldUnits = lots.reduce((s, l) => s + l.units, 0);
    if (heldUnits > 0 && base > 0) nav *= growth;
    else if (heldUnits === 0 && r.current_value > 0) {
      // Value with no units on record (e.g. first row typed as value only): treat it as one lot at this NAV.
      lots.push({ month: r.month, units: r.current_value / nav, nav });
    }
    prevValue = r.current_value;
  }
  const costHeld = lots.reduce((s, l) => s + l.units * l.nav, 0);
  return { lots, nav, latestMonth: sorted.length ? sorted[sorted.length - 1].month : null, costHeld };
}

export function monthsBetween(from: string, to: string): number {
  return Number(to.slice(0, 4)) * 12 + Number(to.slice(5, 7)) - (Number(from.slice(0, 4)) * 12 + Number(from.slice(5, 7)));
}

export function addMonthsIso(month: string, n: number): string {
  const total = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}-01`;
}

export interface GainBuckets {
  withdrawn: number;
  /** Cost of the units sold (your own money coming back, not taxed). */
  principal: number;
  equityShort: number;
  equityLong: number;
  otherShort: number;
  otherLong: number;
  debt: number;
}

export interface SwpTax extends GainBuckets {
  /** Tax before cess, by kind. */
  taxEquityShort: number;
  taxEquityLong: number;
  taxOtherLong: number;
  taxSlab: number;
  cess: number;
  tax: number;
  /** Equity LTCG covered by the yearly exemption. */
  exemptionUsed: number;
  effectiveRatePct: number;
  netInHand: number;
}

/**
 * Tax on the next 12 months of withdrawing `monthly` (FIFO), with the
 * portfolio growing at `returnPct` meanwhile. Each withdrawal is split by
 * the fund mix (equity / debt / other) and each slice by how long its lot
 * was held.
 */
export function swpTaxForYear(opts: {
  unitized: Unitized;
  monthly: number;
  returnPct: number;
  slabPct: number;
  mix?: TaxMix;
  months?: number;
}): SwpTax {
  const mix = normaliseMix(opts.mix ?? ALL_EQUITY);
  const months = opts.months ?? 12;
  const lots = opts.unitized.lots.map((l) => ({ ...l }));
  const g = Math.pow(1 + opts.returnPct / 100, 1 / 12);
  let nav = opts.unitized.nav;
  const start = opts.unitized.latestMonth ?? "2000-01-01";
  const b: GainBuckets = { withdrawn: 0, principal: 0, equityShort: 0, equityLong: 0, otherShort: 0, otherLong: 0, debt: 0 };
  for (let i = 1; i <= months; i++) {
    nav *= g;
    const month = addMonthsIso(start, i);
    let need = opts.monthly / nav;
    while (need > 1e-12 && lots.length) {
      const lot = lots[0];
      const take = Math.min(lot.units, need);
      lot.units -= take;
      need -= take;
      if (lot.units <= 1e-12) lots.shift();
      const proceeds = take * nav;
      const cost = take * lot.nav;
      const gain = proceeds - cost;
      const held = monthsBetween(lot.month, month);
      b.withdrawn += proceeds;
      b.principal += cost;
      if (held > MF_TAX.equityLongAfterMonths) b.equityLong += gain * mix.equity;
      else b.equityShort += gain * mix.equity;
      if (held > MF_TAX.otherLongAfterMonths) b.otherLong += gain * mix.other;
      else b.otherShort += gain * mix.other;
      b.debt += gain * mix.debt;
    }
  }
  const slab = opts.slabPct / 100;
  // A loss in one bucket offsets gains in the same kind only (simplified).
  const exemptionUsed = Math.min(Math.max(0, b.equityLong), MF_TAX.equityLtcgExemption);
  const taxEquityShort = Math.max(0, b.equityShort) * (MF_TAX.equityStcgPct / 100);
  const taxEquityLong = Math.max(0, b.equityLong - MF_TAX.equityLtcgExemption) * (MF_TAX.equityLtcgPct / 100);
  const taxOtherLong = Math.max(0, b.otherLong) * (MF_TAX.otherLtcgPct / 100);
  const taxSlab = Math.max(0, b.debt + b.otherShort) * slab;
  const base = taxEquityShort + taxEquityLong + taxOtherLong + taxSlab;
  const cess = base * (MF_TAX.cessPct / 100);
  const tax = base + cess;
  return {
    ...b,
    taxEquityShort,
    taxEquityLong,
    taxOtherLong,
    taxSlab,
    cess,
    tax,
    exemptionUsed,
    effectiveRatePct: b.withdrawn > 0 ? (tax / b.withdrawn) * 100 : 0,
    netInHand: b.withdrawn - tax,
  };
}

/**
 * The biggest monthly SWP whose equity part pays no tax over the next 12
 * months: equity long-term gains stay inside the ₹1.25 L exemption and
 * there are no short-term equity gains. Debt / other funds are taxed on
 * any gain, so they are left out of this test. 0 if even ₹100 is taxed.
 */
export function taxFreeMonthlySwp(opts: { unitized: Unitized; returnPct: number; slabPct: number; mix?: TaxMix; cap: number }): number {
  const taxAt = (m: number) => {
    const t = swpTaxForYear({ ...opts, monthly: m });
    return t.taxEquityShort + t.taxEquityLong;
  };
  if (opts.cap <= 0 || taxAt(Math.min(opts.cap, 100)) > 0.5) return 0;
  if (taxAt(opts.cap) <= 0.5) return opts.cap;
  let lo = 100;
  let hi = opts.cap;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (taxAt(mid) <= 0.5) lo = mid;
    else hi = mid;
  }
  return Math.floor(lo / 100) * 100;
}

// ---------------------------------------------------------------------------
// Grow-then-withdraw simulation
// ---------------------------------------------------------------------------

export interface PlanInput {
  corpus: number;
  /** Monthly SIP during the growth phase. */
  sip: number;
  /** SIP rises this % once a year. */
  sipStepUpPct: number;
  /** Years of SIP before the SWP starts (0 = start now). */
  growYears: number;
  /** Monthly SWP at the moment it starts (in that year's money). */
  swpMonthly: number;
  /** SWP rises this % once a year (usually inflation). */
  swpStepUpPct: number;
  /** Years of SWP to simulate. */
  swpYears: number;
  /** Yearly return while growing. */
  returnPct: number;
  /** Yearly return once withdrawing (often a little safer mix). */
  swpReturnPct: number;
}

export interface PlanPoint {
  /** Years from now. */
  year: number;
  value: number;
  /** Cumulative money put in from now (today's corpus counts at year 0). */
  putIn: number;
  /** Cumulative money taken out. */
  takenOut: number;
  /** Monthly SWP being paid this year (0 in the growth phase). */
  swp: number;
  phase: "grow" | "swp";
}

export interface PlanResult {
  points: PlanPoint[];
  /** Value when the SWP starts. */
  corpusAtSwp: number;
  /** Monthly SWP in its first month. */
  firstSwp: number;
  /** Months after the SWP starts when the money ran out, or null. */
  depletedAfterMonths: number | null;
  endValue: number;
  totalWithdrawn: number;
}

const monthlyRate = (yearlyPct: number) => Math.pow(1 + yearlyPct / 100, 1 / 12) - 1;

/**
 * Month by month: SIP goes in at the start of the month, the SWP comes out
 * at the start of the month, the rest grows. `yearReturn(y)` overrides the
 * yearly return for year y (Monte Carlo and stress tests).
 */
export function runPlan(input: PlanInput, yearReturn?: (year: number, phase: "grow" | "swp") => number): PlanResult {
  let value = Math.max(0, input.corpus);
  let putIn = value;
  let takenOut = 0;
  const points: PlanPoint[] = [{ year: 0, value, putIn, takenOut, swp: input.growYears === 0 ? input.swpMonthly : 0, phase: input.growYears === 0 ? "swp" : "grow" }];
  const growMonths = Math.max(0, Math.round(input.growYears * 12));
  const swpMonths = Math.max(0, Math.round(input.swpYears * 12));
  let sip = input.sip;
  let swp = input.swpMonthly;
  let corpusAtSwp = growMonths === 0 ? value : 0;
  let depleted: number | null = null;
  const total = growMonths + swpMonths;
  let rate = 0;
  for (let m = 0; m < total; m++) {
    const phase: "grow" | "swp" = m < growMonths ? "grow" : "swp";
    const yearIdx = Math.floor(m / 12);
    if (m % 12 === 0 || m === growMonths) {
      const yr = yearReturn ? yearReturn(yearIdx, phase) : phase === "grow" ? input.returnPct : input.swpReturnPct;
      rate = monthlyRate(yr);
    }
    if (phase === "grow") {
      if (m > 0 && m % 12 === 0) sip *= 1 + input.sipStepUpPct / 100;
      value += sip;
      putIn += sip;
    } else {
      const k = m - growMonths;
      if (k === 0) corpusAtSwp = value;
      if (k > 0 && k % 12 === 0) swp *= 1 + input.swpStepUpPct / 100;
      const out = Math.min(value, swp);
      value -= out;
      takenOut += out;
      if (depleted === null && (out < swp - 0.5 || (value <= 0.5 && k < swpMonths - 1))) depleted = k + 1;
    }
    value = value * (1 + rate);
    if ((m + 1) % 12 === 0) {
      points.push({ year: (m + 1) / 12, value, putIn, takenOut, swp: phase === "swp" ? swp : 0, phase });
    }
  }
  return { points, corpusAtSwp, firstSwp: input.swpMonthly, depletedAfterMonths: depleted, endValue: value, totalWithdrawn: takenOut };
}

/** Largest first-month SWP (rising `stepUpPct` a year) that lasts `years` at `returnPct`. */
export function maxSwpForYears(corpus: number, returnPct: number, stepUpPct: number, years: number): number {
  if (corpus <= 0 || years <= 0) return 0;
  const lasts = (w: number) => {
    const r = runPlan({ corpus, sip: 0, sipStepUpPct: 0, growYears: 0, swpMonthly: w, swpStepUpPct: stepUpPct, swpYears: years, returnPct, swpReturnPct: returnPct });
    return r.depletedAfterMonths === null;
  };
  let lo = 0;
  let hi = corpus;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (lasts(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/**
 * Largest first-month SWP (rising with inflation) that keeps the corpus's
 * buying power intact for ever: after a year of withdrawals the corpus has
 * grown by at least inflation. Zero when returns don't beat inflation.
 */
export function perpetualSwp(corpus: number, returnPct: number, inflationPct: number): number {
  if (corpus <= 0 || returnPct <= inflationPct) return 0;
  const keeps = (w: number) => {
    const r = runPlan({ corpus, sip: 0, sipStepUpPct: 0, growYears: 0, swpMonthly: w, swpStepUpPct: inflationPct, swpYears: 1, returnPct, swpReturnPct: returnPct });
    return r.endValue >= corpus * (1 + inflationPct / 100) - 1;
  };
  let lo = 0;
  let hi = corpus / 12;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (keeps(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** Monthly SIP needed (rising `stepUpPct` a year) so that the SWP lasts its full horizon. Null if over ₹10 Cr a month. */
export function requiredSipForSwp(input: PlanInput): number | null {
  const lasts = (sip: number) => runPlan({ ...input, sip }).depletedAfterMonths === null;
  if (lasts(0)) return 0;
  let hi = 1e5;
  while (!lasts(hi)) {
    hi *= 2;
    if (hi > 1e8) return null;
  }
  let lo = 0;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (lasts(mid)) hi = mid;
    else lo = mid;
  }
  return Math.ceil(hi / 100) * 100;
}

/** `amount` in `years` years, in today's money. */
export function realValue(amount: number, inflationPct: number, years: number): number {
  return amount / Math.pow(1 + inflationPct / 100, years);
}

// ---------------------------------------------------------------------------
// Sequence-of-returns risk
// ---------------------------------------------------------------------------

/** Small fast seeded PRNG so the same inputs always show the same odds. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface MonteCarloResult {
  /** Share of paths where the money lasted the whole SWP horizon (0-100). */
  successPct: number;
  /** Value by year: 10th, 50th and 90th percentile. */
  bands: Array<{ year: number; p10: number; p50: number; p90: number }>;
  /** Median years the money lasted on paths that ran out (null if none ran out). */
  medianDepletionYear: number | null;
  paths: number;
}

/**
 * Yearly returns drawn from a log-normal with the given average (arithmetic
 * mean ≈ returnPct) and volatility. Same seed → same answer.
 */
export function monteCarlo(input: PlanInput, volPct: number, paths = 400, seed = 7): MonteCarloResult {
  const rand = mulberry32(seed);
  const normal = () => {
    let u = 0;
    while (u === 0) u = rand();
    const v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const sigma = Math.max(0, volPct) / 100;
  const logSigma = Math.sqrt(Math.log(1 + (sigma * sigma) / Math.pow(1 + input.returnPct / 100, 2)));
  const drift = (pct: number) => Math.log(1 + pct / 100) - (logSigma * logSigma) / 2;
  const years = Math.ceil(input.growYears + input.swpYears);
  const byYear: number[][] = Array.from({ length: years + 1 }, () => []);
  let ok = 0;
  const depletions: number[] = [];
  for (let p = 0; p < paths; p++) {
    const draws = Array.from({ length: years + 1 }, () => normal());
    const res = runPlan(input, (y, phase) => (Math.exp(drift(phase === "grow" ? input.returnPct : input.swpReturnPct) + logSigma * draws[y]) - 1) * 100);
    if (res.depletedAfterMonths === null) ok++;
    else depletions.push(input.growYears + res.depletedAfterMonths / 12);
    for (const pt of res.points) if (pt.year <= years) byYear[Math.round(pt.year)].push(pt.value);
  }
  const pct = (arr: number[], q: number) => {
    if (!arr.length) return 0;
    const s = [...arr].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))];
  };
  depletions.sort((a, b) => a - b);
  return {
    successPct: (ok / paths) * 100,
    bands: byYear.map((vals, year) => ({ year, p10: pct(vals, 0.1), p50: pct(vals, 0.5), p90: pct(vals, 0.9) })),
    medianDepletionYear: depletions.length ? depletions[Math.floor(depletions.length / 2)] : null,
    paths,
  };
}

/** A bad start: the first two SWP years return -20% and -10%, then the normal return. */
export function badStartReturns(input: PlanInput) {
  return (y: number, phase: "grow" | "swp") => {
    if (phase === "grow") return input.returnPct;
    const k = y - Math.floor(input.growYears);
    return k === 0 ? -20 : k === 1 ? -10 : input.swpReturnPct;
  };
}

/** Typical yearly volatility for a fund mix: equity ~16%, other ~12%, debt ~4%. */
export function mixVolatility(mix: TaxMix): number {
  const m = normaliseMix(mix);
  return Math.round(16 * m.equity + 4 * m.debt + 12 * m.other);
}

/** Traffic-light for an SWP as a share of the corpus a year. */
export function withdrawalRateTone(ratePct: number): "green" | "amber" | "red" {
  if (ratePct <= 4) return "green";
  if (ratePct <= 6) return "amber";
  return "red";
}
