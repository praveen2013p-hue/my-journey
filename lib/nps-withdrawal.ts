/**
 * NPS withdrawal rules and the what-if planner maths (DECISIONS.md, "NPS
 * withdrawals"). Pure functions, no I/O, no Date objects (months are
 * "yyyy-mm-01" strings like the rest of the trackers).
 *
 * Rules follow the PFRDA (Exits and Withdrawals under NPS) Amendment
 * Regulations notified 16 Dec 2025 (PFRDA press release 19 Dec 2025):
 *
 * Exit at 60 / superannuation (or, All Citizen Model, after 15 years):
 *   - corpus <= Rs 8 lakh: up to 100% lump sum (or SLW/SUR).
 *   - Rs 8-12 lakh: up to Rs 6 lakh now + the rest over at least 6 years
 *     (SUR) or as an annuity - or the normal split below.
 *   - above Rs 12 lakh: non-government up to 80% lump sum / at least 20%
 *     annuity; government up to 60% / at least 40%.
 * Exit before that (premature): corpus <= Rs 5 lakh fully as lump sum,
 *   otherwise up to 20% lump sum / at least 80% annuity. No lock-in.
 * Partial withdrawal (Tier I): up to 25% of your OWN contributions (not
 *   employer money, not returns); for a repeat withdrawal, 25% of what you
 *   put in since the last one. Before 60: at most 4, at least 4 years apart.
 *   After 60: no count limit, 3 years apart.
 * Tier II: no lock-in, withdraw any time.
 *
 * Tax (Income-tax Act 2025 kept the old Act's treatment): up to 60% of the
 * corpus taken as lump sum at exit is tax-free; anything above 60% (only
 * possible for non-government after the 80% rule) is added to income and
 * taxed at slab; the pension the annuity pays is taxed as income every
 * year; a partial withdrawal within the 25% limit is tax-free. Phased
 * lump sums (SUR) are not yet clarified by CBDT - treated here like a
 * lump sum. These are estimates and labelled as such in the UI.
 */

import type { NpsEntryRow, NpsWithdrawalKind } from "./db/schema-types";
import { shiftMonth } from "./month-utils";

export const NPS_RULES_SOURCE = "PFRDA exit & withdrawal rules, amended 16 Dec 2025";

export type NpsSector = "all_citizen" | "corporate" | "government";

export const SECTOR_LABEL: Record<NpsSector, string> = {
  all_citizen: "All Citizen",
  corporate: "Corporate",
  government: "Government",
};

export const WITHDRAWAL_KIND_LABEL: Record<NpsWithdrawalKind, string> = {
  partial: "Partial withdrawal (Tier I)",
  tier2: "Tier II withdrawal",
  exit: "Exit lump sum",
  other: "Other",
};

export const LAKH = 100_000;
const SMALL_NORMAL = 8 * LAKH;
const MID_NORMAL = 12 * LAKH;
const MID_LUMP_CAP = 6 * LAKH;
const SMALL_PREMATURE = 5 * LAKH;
export const TAX_FREE_LUMP_PCT = 60;
export const PARTIAL_PCT = 25;
export const PARTIAL_MAX_BEFORE_60 = 4;
export const PARTIAL_GAP_YEARS_BEFORE_60 = 4;
export const PARTIAL_GAP_YEARS_AFTER_60 = 3;
/** Health and education cess on top of slab tax. */
const CESS = 0.04;

export type ExitBand = "small" | "mid" | "large";

export interface ExitRule {
  /** Normal = at 60 / superannuation / 15 years (All Citizen); premature = before that. */
  normal: boolean;
  band: ExitBand;
  /** Highest lump-sum share allowed under the main split, as % of corpus. */
  maxLumpPct: number;
  /** Lowest annuity share under the main split, as % of corpus. */
  minAnnuityPct: number;
  /** True when the whole corpus may be taken without buying an annuity. */
  fullLumpAllowed: boolean;
  /** The Rs 8-12 lakh band's alternative: this much now, the rest over 6+ years (no annuity needed). */
  surUpfront: number | null;
  /** Short plain-language explanation of the rule that applies. */
  text: string;
}

/** True when leaving NPS at this point counts as a normal exit rather than a premature one. */
export function isNormalExit(sector: NpsSector, age: number, yearsInNps: number, retireAge = 60): boolean {
  if (age >= 60) return true;
  if (sector === "all_citizen") return yearsInNps >= 15;
  // Corporate / government: superannuation age set by the employer.
  return age >= retireAge && retireAge >= 55;
}

export function exitRule(corpus: number, sector: NpsSector, normal: boolean): ExitRule {
  const govt = sector === "government";
  if (!normal) {
    if (corpus <= SMALL_PREMATURE) {
      return { normal, band: "small", maxLumpPct: 100, minAnnuityPct: 0, fullLumpAllowed: true, surUpfront: null, text: "Early exit with ₹5 lakh or less: you can take it all" };
    }
    return { normal, band: "large", maxLumpPct: 20, minAnnuityPct: 80, fullLumpAllowed: false, surUpfront: null, text: "Early exit: up to 20% as cash, at least 80% must buy a pension" };
  }
  const split = govt ? 60 : 80;
  if (corpus <= SMALL_NORMAL) {
    return { normal, band: "small", maxLumpPct: 100, minAnnuityPct: 0, fullLumpAllowed: true, surUpfront: null, text: "₹8 lakh or less: you can take it all" };
  }
  if (corpus <= MID_NORMAL) {
    return {
      normal,
      band: "mid",
      maxLumpPct: split,
      minAnnuityPct: 100 - split,
      fullLumpAllowed: false,
      surUpfront: MID_LUMP_CAP,
      text: `₹8-12 lakh: ${split}/${100 - split} split, or ₹6 lakh now and the rest paid out over 6+ years`,
    };
  }
  return {
    normal,
    band: "large",
    maxLumpPct: split,
    minAnnuityPct: 100 - split,
    fullLumpAllowed: false,
    surUpfront: null,
    text: `Up to ${split}% as cash, at least ${100 - split}% must buy a pension`,
  };
}

export interface ExitSplit {
  corpus: number;
  lumpSum: number;
  annuity: number;
  lumpPct: number;
  taxFreeLump: number;
  taxableLump: number;
  /** Slab tax + 4% cess on the taxable part of the lump sum. */
  lumpTax: number;
  monthlyPension: number;
  /** After slab tax + cess (pension is income every year). */
  monthlyPensionAfterTax: number;
}

/**
 * Splits a corpus at exit. `wantedLumpPct` is clamped to what the rule
 * allows. Pension = annuity x rate / 12 (a level life annuity; return of
 * purchase price plans pay less).
 */
export function splitAtExit(
  corpus: number,
  rule: ExitRule,
  wantedLumpPct: number,
  annuityRatePct: number,
  slabPct: number,
): ExitSplit {
  const c = Math.max(0, corpus);
  const lumpPct = Math.min(rule.maxLumpPct, Math.max(0, wantedLumpPct));
  const lumpSum = (c * lumpPct) / 100;
  const annuity = c - lumpSum;
  const taxFreeLump = Math.min(lumpSum, (c * TAX_FREE_LUMP_PCT) / 100);
  const taxableLump = Math.max(0, lumpSum - taxFreeLump);
  const rate = Math.max(0, slabPct) / 100;
  const lumpTax = taxableLump * rate * (1 + CESS);
  const monthlyPension = (annuity * Math.max(0, annuityRatePct)) / 100 / 12;
  return {
    corpus: c,
    lumpSum,
    annuity,
    lumpPct,
    taxFreeLump,
    taxableLump,
    lumpTax,
    monthlyPension,
    monthlyPensionAfterTax: monthlyPension * (1 - rate * (1 + CESS)),
  };
}

export interface ProjectionPoint {
  /** Whole years from today. */
  year: number;
  age: number | null;
  value: number;
  /** Today's corpus + every new rupee put in (no growth). */
  putIn: number;
}

/**
 * Monthly compounding: yearly return converted to its exact monthly rate,
 * contribution added at the start of each month, raised by `stepUpPct`
 * once a year.
 */
export function projectNps(opts: {
  corpus: number;
  monthly: number;
  stepUpPct: number;
  returnPct: number;
  months: number;
  age: number | null;
}): { points: ProjectionPoint[]; finalValue: number; finalPutIn: number } {
  const r = Math.pow(1 + opts.returnPct / 100, 1 / 12) - 1;
  let value = Math.max(0, opts.corpus);
  let putIn = value;
  let monthly = Math.max(0, opts.monthly);
  const points: ProjectionPoint[] = [{ year: 0, age: opts.age, value, putIn }];
  const months = Math.max(0, Math.round(opts.months));
  for (let m = 1; m <= months; m++) {
    value = (value + monthly) * (1 + r);
    putIn += monthly;
    if (m % 12 === 0) {
      monthly *= 1 + opts.stepUpPct / 100;
    }
    if (m % 12 === 0 || m === months) {
      const year = m / 12;
      points.push({ year, age: opts.age === null ? null : opts.age + year, value, putIn });
    }
  }
  return { points, finalValue: value, finalPutIn: putIn };
}

/** Today's money: divides by (1 + inflation)^years. */
export function inTodaysMoney(amount: number, inflationPct: number, years: number): number {
  return amount / Math.pow(1 + inflationPct / 100, Math.max(0, years));
}

export interface PartialWithdrawalStatus {
  /** Partial withdrawals recorded so far (oldest first). */
  history: Array<{ month: string; amount: number }>;
  usedBefore60: number;
  /** null after 60 (no count limit). */
  remaining: number | null;
  /** Your own money put in since the last partial withdrawal (or since the start). */
  ownSinceLast: number;
  /** 25% of ownSinceLast. */
  limit: number;
  /** Earliest month the next one is allowed, or null when allowed now. */
  nextAllowedMonth: string | null;
  /** All rules met right now. */
  allowedNow: boolean;
  /** Reason it is not allowed now, in plain words. */
  blockedBy: string | null;
}

/**
 * Where partial withdrawals stand today. `ownSharePct` is the share of
 * each month's contribution that is the subscriber's own money (employer
 * contributions do not count towards the 25%). `ageAt` gives the
 * subscriber's age in a given month, or null when unknown (then the
 * before-60 rules are assumed, the stricter case).
 */
export function partialWithdrawalStatus(
  entries: NpsEntryRow[],
  asOfMonth: string,
  ownSharePct: number,
  ageAt: (month: string) => number | null,
): PartialWithdrawalStatus {
  const sorted = [...entries].sort((a, b) => (a.month < b.month ? -1 : 1));
  const history = sorted
    .filter((e) => e.withdrawal > 0 && e.withdrawal_kind === "partial")
    .map((e) => ({ month: e.month, amount: e.withdrawal }));
  const last = history[history.length - 1];
  const share = Math.min(100, Math.max(0, ownSharePct)) / 100;
  const ownSinceLast = sorted
    .filter((e) => !last || e.month > last.month)
    .reduce((s, e) => s + Math.max(0, e.amount_added) * share, 0);
  const usedBefore60 = history.filter((h) => {
    const a = ageAt(h.month);
    return a === null || a < 60;
  }).length;
  const ageNow = ageAt(asOfMonth);
  const after60 = ageNow !== null && ageNow >= 60;
  const remaining = after60 ? null : Math.max(0, PARTIAL_MAX_BEFORE_60 - usedBefore60);
  const gapYears = after60 ? PARTIAL_GAP_YEARS_AFTER_60 : PARTIAL_GAP_YEARS_BEFORE_60;
  const nextAllowed = last ? shiftMonth(last.month, gapYears * 12) : null;
  const waiting = nextAllowed !== null && nextAllowed > asOfMonth;
  let blockedBy: string | null = null;
  if (remaining === 0) blockedBy = `All ${PARTIAL_MAX_BEFORE_60} partial withdrawals before 60 are used`;
  else if (waiting) blockedBy = `Needs a ${gapYears}-year gap since the last one`;
  else if (ownSinceLast <= 0) blockedBy = "No new contributions since the last one";
  return {
    history,
    usedBefore60,
    remaining,
    ownSinceLast,
    limit: (ownSinceLast * PARTIAL_PCT) / 100,
    nextAllowedMonth: waiting ? nextAllowed : null,
    allowedNow: blockedBy === null,
    blockedBy,
  };
}

/** Whole years between two "yyyy-mm-01" months (floor). */
export function yearsBetween(from: string, to: string): number {
  const a = Number(from.slice(0, 4)) * 12 + Number(from.slice(5, 7));
  const b = Number(to.slice(0, 4)) * 12 + Number(to.slice(5, 7));
  return Math.floor((b - a) / 12);
}

/** Age (whole years) in `month` for someone born in `birthMonth` ("yyyy-mm-01"). */
export function ageInMonth(birthMonth: string | null, month: string): number | null {
  if (!birthMonth) return null;
  return yearsBetween(birthMonth, month);
}

/** For each partial withdrawal, the 25% limit that applied then (own contributions since the previous partial, up to and including that month). */
export function partialLimitsByMonth(entries: NpsEntryRow[], ownSharePct: number): Map<string, number> {
  const share = Math.min(100, Math.max(0, ownSharePct)) / 100;
  const sorted = [...entries].sort((a, b) => (a.month < b.month ? -1 : 1));
  const out = new Map<string, number>();
  let own = 0;
  for (const e of sorted) {
    own += Math.max(0, e.amount_added) * share;
    if (e.withdrawal > 0 && e.withdrawal_kind === "partial") {
      out.set(e.month, (own * PARTIAL_PCT) / 100);
      own = 0;
    }
  }
  return out;
}

export interface PlantGrowth {
  /** Growth steps: +1 for a normal month put in, up to +2 for a bigger month, -1 for a withdrawal month. */
  steps: number;
  /** 0-1 size of the plant (120 steps = fully grown, 10 years of SIPs). */
  size: number;
  stage: "seed" | "sprout" | "sapling" | "young tree" | "tree" | "big tree";
  /** One fruit per 5% gain on net invested, at most 16; none on a loss. */
  fruits: number;
  /** The latest month added money (its new leaf glows). */
  grewThisMonth: boolean;
}

export const STEPS_FULL_GROWN = 120;
export const GAIN_PCT_PER_FRUIT = 5;
const MAX_FRUITS = 16;

/**
 * The Overview sapling (DECISIONS.md, "NPS sapling"). Growth follows what
 * you put in, fruit follows what the market added:
 * - each month with money in = 1 step; a bigger month (e.g. a lump sum)
 *   counts as its size against your usual monthly amount, at most 2 steps;
 * - a month with a withdrawal loses 1 step;
 * - fruits = gain % on net invested / 5, capped at 16.
 */
export function plantGrowth(entries: NpsEntryRow[], gainPct: number | null): PlantGrowth {
  const sorted = [...entries].sort((a, b) => (a.month < b.month ? -1 : 1));
  const adds = sorted.map((e) => e.amount_added).filter((a) => a > 0).sort((a, b) => a - b);
  const usual = adds.length ? adds[Math.floor(adds.length / 2)] : 0;
  let steps = 0;
  for (const e of sorted) {
    if (e.amount_added > 0 && usual > 0) steps += Math.min(2, Math.max(0.5, e.amount_added / usual));
    if (e.withdrawal > 0) steps -= 1;
  }
  steps = Math.max(0, Math.round(steps));
  const size = Math.min(1, steps / STEPS_FULL_GROWN);
  const stage: PlantGrowth["stage"] =
    steps === 0 ? "seed" : steps < 12 ? "sprout" : steps < 36 ? "sapling" : steps < 72 ? "young tree" : steps < STEPS_FULL_GROWN ? "tree" : "big tree";
  const fruits = gainPct !== null && gainPct > 0 ? Math.min(MAX_FRUITS, Math.floor(gainPct / GAIN_PCT_PER_FRUIT)) : 0;
  const last = sorted[sorted.length - 1];
  return { steps, size, stage, fruits, grewThisMonth: !!last && last.amount_added > 0 };
}
