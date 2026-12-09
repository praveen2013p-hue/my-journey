/*
 * Extra insight for the Mutual Fund / NPS trackers, all derived from the
 * monthly entries already stored (no new data): month-by-month market
 * return, where the money came from (SIP / lumpsum / STP), and a goal
 * projection ("when do I reach ₹50 Cr?").
 */
import { requiredMonthlySip, sipFutureValue, lumpsumFutureValue } from "./personal-space/finance";

export interface MonthlyEntryLike {
  /** yyyy-mm-01 */
  month: string;
  amount_added: number;
  withdrawal: number;
  current_value: number;
  sip_amount?: number | null;
  lumpsum_amount?: number | null;
  stp_amount?: number | null;
  other_amount?: number | null;
}

function nextMonth(month: string): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
}

/**
 * The market's own return each month, with that month's money taken out:
 * (value - (last value + net added)) / (last value + net added).
 * Only for a month that directly follows the previous entry; never guessed
 * across a gap.
 */
export function monthlyReturns(entries: MonthlyEntryLike[]): Map<string, number> {
  const sorted = [...entries].sort((a, b) => a.month.localeCompare(b.month));
  const out = new Map<string, number>();
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const cur = sorted[i];
    if (nextMonth(prev.month) !== cur.month.slice(0, 10)) continue;
    const base = prev.current_value + cur.amount_added - cur.withdrawal;
    if (base <= 0) continue;
    out.set(cur.month.slice(0, 7), ((cur.current_value - base) / base) * 100);
  }
  return out;
}

export interface ReturnsYear {
  year: string;
  /** Index 0 = Jan; null where there's no figure. */
  months: Array<number | null>;
  /** The months compounded together; null with no months. */
  total: number | null;
}

export function returnsByYear(returns: Map<string, number>): ReturnsYear[] {
  const years = new Map<string, Array<number | null>>();
  for (const [ym, pct] of returns) {
    const y = ym.slice(0, 4);
    const row = years.get(y) ?? Array<number | null>(12).fill(null);
    row[Number(ym.slice(5, 7)) - 1] = pct;
    years.set(y, row);
  }
  return [...years.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([year, months]) => {
      const vals = months.filter((m): m is number => m != null);
      const total = vals.length ? (vals.reduce((acc, p) => acc * (1 + p / 100), 1) - 1) * 100 : null;
      return { year, months, total };
    });
}

export interface ContributionMix {
  sip: number;
  lumpsum: number;
  stp: number;
  other: number;
  withdrawn: number;
}

export function contributionMix(entries: MonthlyEntryLike[]): ContributionMix {
  const mix: ContributionMix = { sip: 0, lumpsum: 0, stp: 0, other: 0, withdrawn: 0 };
  for (const e of entries) {
    const classified = e.sip_amount != null || e.lumpsum_amount != null || e.stp_amount != null || e.other_amount != null;
    if (classified) {
      mix.sip += e.sip_amount ?? 0;
      mix.lumpsum += e.lumpsum_amount ?? 0;
      mix.stp += e.stp_amount ?? 0;
      mix.other += e.other_amount ?? 0;
    } else {
      mix.other += e.amount_added;
    }
    mix.withdrawn += e.withdrawal;
  }
  return mix;
}

/** Average net monthly contribution over the last `window` entries (default a year). */
export function recentMonthlyContribution(entries: MonthlyEntryLike[], window = 12): number {
  const sorted = [...entries].sort((a, b) => b.month.localeCompare(a.month)).slice(0, window);
  if (!sorted.length) return 0;
  return sorted.reduce((s, e) => s + e.amount_added - e.withdrawal, 0) / sorted.length;
}

/**
 * The SIP actually running now: the latest month's `sip_amount` (lumpsums,
 * STPs and one-offs left out, since they are not a monthly habit). Falls
 * back to the most recent month that had a SIP, within the last 3 entries,
 * so a single skipped month doesn't read as "no SIP".
 */
export function currentMonthlySip(entries: MonthlyEntryLike[]): number {
  const sorted = [...entries].sort((a, b) => b.month.localeCompare(a.month)).slice(0, 3);
  for (const e of sorted) {
    if ((e.sip_amount ?? 0) > 0) return e.sip_amount as number;
  }
  return 0;
}

/** Months until `current` + `monthly` a month, growing at `annualPct`, reaches `target`; null if not within 80 years. */
export function monthsToTarget(current: number, monthly: number, annualPct: number, target: number): number | null {
  if (current >= target) return 0;
  // Grow in yearly steps to find the bracket, then refine by month.
  for (let m = 1; m <= 960; m++) {
    const fv = lumpsumFutureValue(current, annualPct, m) + sipFutureValue(Math.max(0, monthly), annualPct, m);
    if (fv >= target) return m;
  }
  return null;
}

/** yyyy-mm, `months` after the month given as yyyy-mm or yyyy-mm-dd. */
export function addMonths(month: string, months: number): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7)) - 1 + months;
  return `${y + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}`;
}

export { requiredMonthlySip };
