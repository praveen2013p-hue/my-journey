/**
 * Mutual fund withdrawal (SWP) and planner maths (DECISIONS.md, "Mutual
 * Funds redesign"). Pure functions, no React, so every number on the
 * Withdrawal and Planner tabs is unit-tested.
 *
 * - `runPlan`: grow with a SIP, then withdraw with an SWP, month by month.
 * - solvers: the SWP that keeps its buying power for ever, and the SIP a plan needs.
 * - `monteCarlo`: sequence-of-returns risk with random yearly returns.
 *
 * All of it is an estimate from assumptions the user picks.
 */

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

// ---------------------------------------------------------------------------
// Withdrawal tab: the plain SWP calculator, with inflation
// ---------------------------------------------------------------------------

export interface SwpCalcInput {
  corpus: number;
  monthly: number;
  returnPct: number;
  years: number;
  inflationPct: number;
  /** Raise the monthly withdrawal by inflation once a year. */
  stepUp: boolean;
}

export interface SwpCalcRow {
  year: number;
  opening: number;
  withdrawn: number;
  returns: number;
  closing: number;
  /** Monthly withdrawal paid during this year. */
  monthly: number;
  /** Closing balance in today's money. */
  closingToday: number;
}

export interface SwpCalcResult extends PlanResult {
  rows: SwpCalcRow[];
  /** Final value in today's money (deflated over the full period). */
  finalToday: number;
  /** Total withdrawn, each year's withdrawals counted in today's money. */
  totalWithdrawnToday: number;
  /** Monthly withdrawal in the last year it was paid. */
  lastMonthly: number;
  /** That last monthly withdrawal in today's money. */
  lastMonthlyToday: number;
}

/**
 * Same month-by-month SWP as `runPlan` (withdraw at the start of each
 * month, the rest grows). Money conventions for "today's money": an amount
 * paid during year N (N = 1 is the first year) is divided by
 * (1 + inflation)^(N - 1), so year-one withdrawals are already today's
 * money and an inflation step-up keeps the withdrawal's buying power flat.
 * A balance at the END of year N is divided by (1 + inflation)^N.
 */
export function swpCalculator(input: SwpCalcInput): SwpCalcResult {
  const inf = input.inflationPct;
  const res = runPlan({
    corpus: input.corpus,
    sip: 0,
    sipStepUpPct: 0,
    growYears: 0,
    swpMonthly: input.monthly,
    swpStepUpPct: input.stepUp ? inf : 0,
    swpYears: input.years,
    returnPct: input.returnPct,
    swpReturnPct: input.returnPct,
  });
  const rows: SwpCalcRow[] = res.points.slice(1).map((p, i) => {
    const prev = res.points[i];
    const opening = prev.value;
    const withdrawn = p.takenOut - prev.takenOut;
    return {
      year: p.year,
      opening,
      withdrawn,
      returns: p.value - opening + withdrawn,
      closing: p.value,
      monthly: p.swp,
      closingToday: realValue(p.value, inf, p.year),
    };
  });
  const totalWithdrawnToday = rows.reduce((s, r) => s + realValue(r.withdrawn, inf, r.year - 1), 0);
  const paid = rows.filter((r) => r.withdrawn > 0.5);
  const last = paid.at(-1);
  const lastMonthly = last ? last.monthly : 0;
  return {
    ...res,
    rows,
    finalToday: realValue(res.endValue, inf, input.years),
    totalWithdrawnToday,
    lastMonthly,
    lastMonthlyToday: last ? realValue(lastMonthly, inf, last.year - 1) : 0,
  };
}
