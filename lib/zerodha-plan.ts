/**
 * Pure maths for the Zerodha page (direct ask): each amount grows at a
 * target % a year, and each year a chosen share of that year's earning is
 * kept invested while the rest is taken out. Any year can override the
 * target %, the retain %, or record what it really earned.
 *
 * Retain % is a share of the ORIGINAL amount, not of the earning or the
 * balance (Praveen, 2026-12-11): ₹10L with retain 10% keeps ₹1L each year
 * (never more than that year earned), and the rest of the earning is taken out.
 */

import type { ZerodhaInvestmentRow, ZerodhaYearPlan } from "./db/schema-types";
import type { ZerodhaInvestmentInput } from "./db/zerodha";

export type YearStatus = "ahead" | "near" | "behind" | "planned";

export interface ZerodhaYearRow {
  year: number;
  opening: number;
  targetPct: number;
  /** % of the original amount kept invested this year. */
  retainPct: number;
  /** Opening × target % - what the year should earn. */
  targetEarning: number;
  /** Actual earning if recorded, else null. */
  actualEarning: number | null;
  /** The earning the projection uses: actual when known, else target. */
  earning: number;
  retained: number;
  withdrawn: number;
  closing: number;
  /** How an actual earning compares to target ("planned" when no actual yet). */
  status: YearStatus;
}

export interface ZerodhaProjection {
  rows: ZerodhaYearRow[];
  totalEarning: number;
  totalRetained: number;
  totalWithdrawn: number;
  finalValue: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Actual vs target: at or above = ahead, within 80% = near, else behind. */
export function yearStatus(actual: number | null, target: number): YearStatus {
  if (actual === null) return "planned";
  if (target <= 0) return actual >= target ? "ahead" : "behind";
  if (actual >= target) return "ahead";
  if (actual >= target * 0.8) return "near";
  return "behind";
}

export function projectInvestment(inv: Pick<ZerodhaInvestmentRow, "amount" | "start_year" | "years" | "target_pct" | "retain_pct" | "year_plan">): ZerodhaProjection {
  const byYear = new Map<number, ZerodhaYearPlan>(inv.year_plan.map((p) => [p.year, p]));
  const rows: ZerodhaYearRow[] = [];
  let opening = inv.amount;
  for (let i = 0; i < inv.years; i++) {
    const year = inv.start_year + i;
    const plan = byYear.get(year);
    const targetPct = plan?.target_pct ?? inv.target_pct;
    const retainPct = plan?.retain_pct ?? inv.retain_pct;
    const targetEarning = round2((opening * targetPct) / 100);
    const actualEarning = plan?.actual_earning ?? null;
    const earning = actualEarning ?? targetEarning;
    // Keep retain % of the original amount, capped at what the year earned.
    // A loss can't be "taken out" - it all comes off the capital.
    const keepTarget = round2((inv.amount * retainPct) / 100);
    const retained = earning > 0 ? Math.min(earning, keepTarget) : earning;
    const withdrawn = earning > 0 ? round2(earning - retained) : 0;
    const closing = round2(opening + retained);
    rows.push({
      year,
      opening,
      targetPct,
      retainPct,
      targetEarning,
      actualEarning,
      earning,
      retained,
      withdrawn,
      closing,
      status: yearStatus(actualEarning, targetEarning),
    });
    opening = closing;
  }
  const sum = (k: "earning" | "retained" | "withdrawn") => round2(rows.reduce((s, r) => s + r[k], 0));
  return {
    rows,
    totalEarning: sum("earning"),
    totalRetained: sum("retained"),
    totalWithdrawn: sum("withdrawn"),
    finalValue: rows.length ? rows[rows.length - 1].closing : inv.amount,
  };
}

export interface CombinedYearRow {
  year: number;
  opening: number;
  earning: number;
  retained: number;
  withdrawn: number;
  closing: number;
  /** How many amounts have a plan running this year. */
  activeCount: number;
}

/**
 * All amounts added together, calendar year by calendar year. An amount
 * joins in its start year; after its plan ends it is held at its final
 * value (no further earning) so the combined balance never drops just
 * because one plan finished.
 */
export function combineProjections(
  items: { start_year: number; amount: number; projection: ZerodhaProjection }[],
): CombinedYearRow[] {
  if (items.length === 0) return [];
  const first = Math.min(...items.map((i) => i.start_year));
  const last = Math.max(...items.map((i) => i.projection.rows.at(-1)?.year ?? i.start_year));
  const out: CombinedYearRow[] = [];
  for (let year = first; year <= last; year++) {
    const row: CombinedYearRow = { year, opening: 0, earning: 0, retained: 0, withdrawn: 0, closing: 0, activeCount: 0 };
    for (const item of items) {
      if (year < item.start_year) continue;
      const r = item.projection.rows.find((x) => x.year === year);
      if (r) {
        row.opening += r.opening;
        row.earning += r.earning;
        row.retained += r.retained;
        row.withdrawn += r.withdrawn;
        row.closing += r.closing;
        row.activeCount++;
      } else {
        row.opening += item.projection.finalValue;
        row.closing += item.projection.finalValue;
      }
    }
    for (const k of ["opening", "earning", "retained", "withdrawn", "closing"] as const) row[k] = round2(row[k]);
    out.push(row);
  }
  return out;
}

const num = (raw: unknown): number | null => {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : NaN;
};

/** Checks and cleans a create/update body. Returns a message string when something is wrong. */
export function parseZerodhaInput(body: unknown): ZerodhaInvestmentInput | string {
  if (typeof body !== "object" || body === null) return "Missing details.";
  const b = body as Record<string, unknown>;
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 80) : "";
  if (!name) return "Give the amount a name.";
  const amount = num(b.amount);
  if (amount === null || Number.isNaN(amount) || amount < 0) return "Amount must be 0 or more.";
  const startYear = num(b.start_year);
  if (startYear === null || !Number.isInteger(startYear) || startYear < 1990 || startYear > 2100) return "Pick a start year.";
  const years = num(b.years);
  if (years === null || !Number.isInteger(years) || years < 1 || years > 50) return "Years must be 1 to 50.";
  const targetPct = num(b.target_pct);
  if (targetPct === null || Number.isNaN(targetPct) || targetPct < -100 || targetPct > 1000) return "Target % looks wrong.";
  const retainPct = num(b.retain_pct);
  if (retainPct === null || Number.isNaN(retainPct) || retainPct < 0 || retainPct > 100) return "Retain % must be 0 to 100.";

  const plan: ZerodhaYearPlan[] = [];
  if (b.year_plan !== undefined && !Array.isArray(b.year_plan)) return "Year plan is not a list.";
  for (const raw of (b.year_plan as unknown[] | undefined) ?? []) {
    if (typeof raw !== "object" || raw === null) return "Year plan entry is wrong.";
    const p = raw as Record<string, unknown>;
    const year = num(p.year);
    if (year === null || !Number.isInteger(year) || year < startYear || year >= startYear + years) continue;
    const t = num(p.target_pct);
    const r = num(p.retain_pct);
    const a = num(p.actual_earning);
    if (Number.isNaN(t) || Number.isNaN(r) || Number.isNaN(a)) return `Year ${year} has a value that is not a number.`;
    if (r !== null && (r < 0 || r > 100)) return `Year ${year}: retain % must be 0 to 100.`;
    if (t === null && r === null && a === null) continue;
    plan.push({ year, target_pct: t, retain_pct: r, actual_earning: a });
  }
  plan.sort((x, y) => x.year - y.year);

  const notes = typeof b.notes === "string" && b.notes.trim() ? b.notes.trim().slice(0, 500) : null;
  const market = b.market === "US" ? "US" : "IN";
  return { market, name, amount, start_year: startYear, years, target_pct: targetPct, retain_pct: retainPct, year_plan: plan, notes };
}

export interface ZerodhaNetWorthRow {
  entry: { month: string; amount_added: number; withdrawal: number; current_value: number };
  cumulativeInvested: number;
}

export interface ZerodhaNetWorthEntityData {
  dashboard: {
    latestMonth: string | null;
    totalInvested: number | null;
    currentValue: number | null;
    gainAbs: number | null;
    gainPct: number | null;
    xirrPct: number | null;
  };
  rows: ZerodhaNetWorthRow[];
}

/**
 * Zerodha's share of Net Worth (direct ask): the balance at the START of
 * each year - the combined opening of every amount already begun - counted
 * as one snapshot dated 1 January. Amounts starting in a year count as put
 * in that January; earnings taken out during a year count as withdrawn the
 * next January. Future years are never counted; an amount whose plan starts later counts at its original amount.
 */
export function zerodhaNetWorth(
  investments: Pick<ZerodhaInvestmentRow, "amount" | "start_year" | "years" | "target_pct" | "retain_pct" | "year_plan">[],
  thisYear: number,
): ZerodhaNetWorthEntityData {
  const empty = { latestMonth: null, totalInvested: null, currentValue: null, gainAbs: null, gainPct: null, xirrPct: null };
  if (investments.length === 0) return { dashboard: empty, rows: [] };
  const started = investments.filter((i) => i.start_year <= thisYear);
  // An amount whose plan starts in a later year is already sitting in
  // Zerodha (Praveen, 2026-12-11), so it counts now at its original amount,
  // with no earning until its plan starts.
  const upcoming = investments.filter((i) => i.start_year > thisYear).reduce((s, i) => s + i.amount, 0);

  const items = started.map((i) => ({ start_year: i.start_year, amount: i.amount, projection: projectInvestment(i) }));
  const combined = combineProjections(items);
  const byYear = new Map(combined.map((r) => [r.year, r]));
  const lastClosing = combined.at(-1)?.closing ?? 0;
  const first = started.length ? Math.min(...started.map((i) => i.start_year)) : thisYear;

  const rows: ZerodhaNetWorthRow[] = [];
  let running = 0;
  for (let year = first; year <= thisYear; year++) {
    const added = started.filter((i) => i.start_year === year).reduce((s, i) => s + i.amount, 0) + (year === thisYear ? upcoming : 0);
    const withdrawal = byYear.get(year - 1)?.withdrawn ?? 0;
    running += added - withdrawal;
    const value = (started.length ? (byYear.get(year)?.opening ?? lastClosing) : 0) + (year === thisYear ? upcoming : 0);
    rows.push({
      entry: { month: `${year}-01-01`, amount_added: added, withdrawal, current_value: round2(value) },
      cumulativeInvested: round2(running),
    });
  }
  const latest = rows[rows.length - 1];
  const invested = latest.cumulativeInvested;
  const value = latest.entry.current_value;
  return {
    dashboard: {
      latestMonth: latest.entry.month,
      totalInvested: invested,
      currentValue: value,
      gainAbs: round2(value - invested),
      gainPct: invested > 0 ? ((value - invested) / invested) * 100 : null,
      xirrPct: null,
    },
    rows,
  };
}

/**
 * The same amount priced in another currency: amounts and logged actual
 * earnings times `rate`. Every step of the plan is linear in these, so the
 * whole projection scales exactly (used to show US amounts in rupees and to
 * count them in Net Worth at the live USD/INR rate).
 */
export function convertInvestment<T extends Pick<ZerodhaInvestmentRow, "amount" | "year_plan">>(inv: T, rate: number): T {
  return {
    ...inv,
    amount: round2(inv.amount * rate),
    year_plan: inv.year_plan.map((p) => ({ ...p, actual_earning: p.actual_earning == null ? p.actual_earning : round2(p.actual_earning * rate) })),
  };
}
