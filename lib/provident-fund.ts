/**
 * Pure maths for the Provident Fund page (direct ask; Praveen chose the
 * EPFO method, DECISIONS.md):
 *
 * - Interest is worked out every month on that month's running balance at
 *   the year's rate / 12, and added to the balance once a year, at the end
 *   of March (financial year April-March). Until then it is "earned so far".
 * - A month's contribution starts earning from the NEXT month (EPFO credits
 *   it after the wage month).
 * - A withdrawal stops earning from the month it is taken: that month's
 *   interest is on the balance after the withdrawal. It comes out of your
 *   share and the company's share in proportion to their size.
 * - An opening balance (what the passbook showed when tracking started)
 *   earns from its own month.
 *
 * Everything is recomputed from the entries every time, so adding, editing
 * or deleting a withdrawal (or any entry) always gives correct figures for
 * every month after it.
 */

import type { PfEntryInput } from "./db/provident-fund";
import type { PfEntryKind, PfEntryRow } from "./db/schema-types";

/**
 * EPFO's declared rates, by the year the financial year starts
 * (2025 = FY 2025-26). Sources: EPFO circulars; FY 2025-26 ratified at
 * 8.25% in June 2026. A year after the last one here uses the last rate,
 * marked "expected" until EPFO declares it (or the user sets their own).
 */
export const EPFO_DECLARED_RATES: Readonly<Record<number, number>> = {
  2001: 9.5, 2002: 9.5, 2003: 9.5, 2004: 9.5,
  2005: 8.5, 2006: 8.5, 2007: 8.5, 2008: 8.5, 2009: 8.5,
  2010: 9.5, 2011: 8.25, 2012: 8.5, 2013: 8.75, 2014: 8.75,
  2015: 8.8, 2016: 8.65, 2017: 8.55, 2018: 8.65, 2019: 8.5,
  2020: 8.5, 2021: 8.1, 2022: 8.15, 2023: 8.25, 2024: 8.25, 2025: 8.25,
};
const DECLARED_YEARS = Object.keys(EPFO_DECLARED_RATES).map(Number).sort((a, b) => a - b);
const FIRST_DECLARED = DECLARED_YEARS[0];
const LAST_DECLARED = DECLARED_YEARS[DECLARED_YEARS.length - 1];

export type RateSource = "yours" | "epfo" | "expected";

export interface PfRate {
  rate: number;
  source: RateSource;
}

/** The rate a financial year uses: the user's own if set, else EPFO's, else the latest EPFO rate as "expected". */
export function rateForFy(fyStart: number, userRates: Record<number, number>): PfRate {
  const own = userRates[fyStart];
  if (own !== undefined && Number.isFinite(own)) return { rate: own, source: "yours" };
  const declared = EPFO_DECLARED_RATES[fyStart];
  if (declared !== undefined) return { rate: declared, source: "epfo" };
  if (fyStart < FIRST_DECLARED) return { rate: EPFO_DECLARED_RATES[FIRST_DECLARED], source: "expected" };
  return { rate: EPFO_DECLARED_RATES[LAST_DECLARED], source: "expected" };
}

/** "yyyy-mm-01" -> the year its financial year starts (Jan-Mar belong to the previous year's FY). */
export function fyOf(month: string): number {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return m >= 4 ? y : y - 1;
}

/** 2025 -> "FY 2025-26" */
export function fyLabel(fyStart: number): string {
  return `FY ${fyStart}-${String((fyStart + 1) % 100).padStart(2, "0")}`;
}

export function addMonths(month: string, delta: number): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7)) - 1 + delta;
  const ny = y + Math.floor(m / 12);
  const nm = ((m % 12) + 12) % 12;
  return `${ny}-${String(nm + 1).padStart(2, "0")}-01`;
}

/** The first of the current month, in India time. */
export function currentMonthIst(now = new Date()): string {
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  return `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export interface PfMonthRow {
  month: string;
  fyStart: number;
  rate: number;
  rateSource: RateSource;
  /** Opening balance brought in this month (both shares). */
  broughtIn: number;
  employee: number;
  employer: number;
  /** What was actually taken out (never more than was there). */
  withdrawal: number;
  /** True when a withdrawal asked for more than the balance - it was capped. */
  withdrawalCapped: boolean;
  /** This month's interest (both shares). */
  interest: number;
  /** Interest earned so far this financial year, not yet added to the balance. */
  interestFySoFar: number;
  /** Interest added to the balance this month (only at the end of March). */
  credited: number;
  /** Balance with interest added so far (what the passbook shows). */
  balance: number;
  /** Balance plus interest earned but not yet added - the true worth today. */
  value: number;
  employeeShare: number;
  employerShare: number;
  /** Ids of the entries in this month, for editing. */
  entryIds: string[];
}

export interface PfYearRow {
  fyStart: number;
  label: string;
  rate: number;
  rateSource: RateSource;
  /** Value on 1 April (or 0 for the first year). */
  opening: number;
  broughtIn: number;
  employee: number;
  employer: number;
  withdrawn: number;
  interest: number;
  /** Value at the end of March, or today for the year still running. */
  closing: number;
  /** True while the financial year is still running. */
  running: boolean;
  /** How much bigger the PF got over the year vs its opening (incl. any opening balance entered); null when it started at 0. */
  growthPct: number | null;
  months: number;
}

export interface PfState {
  employee: number;
  employer: number;
  accruedEmployee: number;
  accruedEmployer: number;
}

export interface PfTotals {
  broughtIn: number;
  employee: number;
  employer: number;
  withdrawn: number;
  /** All interest earned, added or not. */
  interest: number;
  /** Interest earned this financial year so far (not yet added). */
  interestFySoFar: number;
  /** Money you and the company put in, less withdrawals. */
  netPutIn: number;
  value: number;
  employeeShare: number;
  employerShare: number;
  /** The last month with a contribution - its amounts drive the projection. */
  lastContribution: { month: string; employee: number; employer: number } | null;
}

export interface PfLedger {
  months: PfMonthRow[];
  years: PfYearRow[];
  totals: PfTotals;
  state: PfState;
  asOf: string | null;
}

type EntryLike = Pick<PfEntryRow, "month" | "kind" | "employee_amount" | "employer_amount" | "withdrawal_amount"> & { id?: string };

const EMPTY_TOTALS: PfTotals = {
  broughtIn: 0, employee: 0, employer: 0, withdrawn: 0, interest: 0, interestFySoFar: 0,
  netPutIn: 0, value: 0, employeeShare: 0, employerShare: 0, lastContribution: null,
};

/**
 * Builds the whole month-by-month ledger from the first entry up to
 * `asOf` (or the last entry, if that is later).
 */
export function buildPfLedger(entries: EntryLike[], userRates: Record<number, number>, asOf: string): PfLedger {
  if (entries.length === 0) {
    return { months: [], years: [], totals: { ...EMPTY_TOTALS }, state: { employee: 0, employer: 0, accruedEmployee: 0, accruedEmployer: 0 }, asOf: null };
  }
  const byMonth = new Map<string, EntryLike[]>();
  for (const e of entries) {
    const key = e.month.slice(0, 7) + "-01";
    byMonth.set(key, [...(byMonth.get(key) ?? []), e]);
  }
  const keys = [...byMonth.keys()].sort();
  const first = keys[0];
  const end = keys[keys.length - 1] > asOf ? keys[keys.length - 1] : asOf;

  let emp = 0, er = 0, accEmp = 0, accEr = 0;
  const months: PfMonthRow[] = [];
  const totals: PfTotals = { ...EMPTY_TOTALS };

  for (let month = first; month <= end; month = addMonths(month, 1)) {
    const list = byMonth.get(month) ?? [];
    const fy = fyOf(month);
    const { rate, source } = rateForFy(fy, userRates);
    const sum = (kind: PfEntryKind, f: (e: EntryLike) => number) => list.filter((e) => e.kind === kind).reduce((s, e) => s + f(e), 0);

    // 1. Opening balance: earns from its own month.
    const inEmp = sum("opening_balance", (e) => e.employee_amount);
    const inEr = sum("opening_balance", (e) => e.employer_amount);
    emp += inEmp;
    er += inEr;

    // 2. Withdrawal: out before this month's interest, in proportion.
    const asked = sum("withdrawal", (e) => e.withdrawal_amount);
    let taken = 0;
    if (asked > 0) {
      const credited = emp + er;
      const fromCredited = Math.min(asked, credited);
      const shareEmp = credited > 0 ? emp / credited : 0.5;
      emp -= fromCredited * shareEmp;
      er -= fromCredited * (1 - shareEmp);
      taken = fromCredited;
      // Anything beyond the credited balance comes out of interest earned so far this year.
      const rest = Math.min(asked - fromCredited, accEmp + accEr);
      if (rest > 0) {
        const acc = accEmp + accEr;
        const accShare = acc > 0 ? accEmp / acc : 0.5;
        accEmp -= rest * accShare;
        accEr -= rest * (1 - accShare);
        taken += rest;
      }
      emp = Math.max(0, emp); er = Math.max(0, er);
    }

    // 3. Interest on the running balance (this month's contribution not yet in).
    const iEmp = (emp * rate) / 1200;
    const iEr = (er * rate) / 1200;
    accEmp += iEmp;
    accEr += iEr;

    // 4. This month's contribution.
    const cEmp = sum("contribution", (e) => e.employee_amount);
    const cEr = sum("contribution", (e) => e.employer_amount);
    emp += cEmp;
    er += cEr;

    // 5. End of March: the year's interest is added to the balance.
    let credited = 0;
    const fySoFar = accEmp + accEr;
    if (month.slice(5, 7) === "03") {
      credited = fySoFar;
      emp += accEmp;
      er += accEr;
      accEmp = 0;
      accEr = 0;
    }

    totals.broughtIn += inEmp + inEr;
    totals.employee += cEmp;
    totals.employer += cEr;
    totals.withdrawn += taken;
    totals.interest += iEmp + iEr;
    if (cEmp + cEr > 0) totals.lastContribution = { month, employee: cEmp, employer: cEr };

    months.push({
      month,
      fyStart: fy,
      rate,
      rateSource: source,
      broughtIn: r2(inEmp + inEr),
      employee: r2(cEmp),
      employer: r2(cEr),
      withdrawal: r2(taken),
      withdrawalCapped: asked - taken > 0.005,
      interest: r2(iEmp + iEr),
      interestFySoFar: r2(fySoFar),
      credited: r2(credited),
      balance: r2(emp + er),
      value: r2(emp + er + accEmp + accEr),
      employeeShare: r2(emp + accEmp),
      employerShare: r2(er + accEr),
      entryIds: list.map((e) => e.id).filter((id): id is string => typeof id === "string"),
    });
  }

  const last = months[months.length - 1];
  totals.interestFySoFar = r2(accEmp + accEr);
  totals.value = last.value;
  totals.employeeShare = last.employeeShare;
  totals.employerShare = last.employerShare;
  totals.netPutIn = r2(totals.broughtIn + totals.employee + totals.employer - totals.withdrawn);
  for (const k of ["broughtIn", "employee", "employer", "withdrawn", "interest"] as const) totals[k] = r2(totals[k]);

  return {
    months,
    years: summariseYears(months),
    totals,
    state: { employee: emp, employer: er, accruedEmployee: accEmp, accruedEmployer: accEr },
    asOf: last.month,
  };
}

function summariseYears(months: PfMonthRow[]): PfYearRow[] {
  const years: PfYearRow[] = [];
  let prevValue = 0;
  for (const m of months) {
    let y = years[years.length - 1];
    if (!y || y.fyStart !== m.fyStart) {
      y = {
        fyStart: m.fyStart, label: fyLabel(m.fyStart), rate: m.rate, rateSource: m.rateSource,
        opening: prevValue, broughtIn: 0, employee: 0, employer: 0, withdrawn: 0, interest: 0,
        closing: 0, running: true, growthPct: null, months: 0,
      };
      years.push(y);
    }
    y.broughtIn += m.broughtIn;
    y.employee += m.employee;
    y.employer += m.employer;
    y.withdrawn += m.withdrawal;
    y.interest += m.interest;
    y.closing = m.value;
    y.months += 1;
    y.running = m.month.slice(5, 7) !== "03";
    prevValue = m.value;
  }
  for (const y of years) {
    const base = y.opening + y.broughtIn;
    y.growthPct = base > 0 ? r2(((y.closing - base) / base) * 100) : null;
    for (const k of ["broughtIn", "employee", "employer", "withdrawn", "interest", "opening", "closing"] as const) y[k] = r2(y[k]);
  }
  return years;
}

export interface PfProjectionPoint {
  /** "yyyy-mm-01" - always 1 April of a year, plus the starting month. */
  month: string;
  value: number;
  putIn: number;
}

export interface PfProjection {
  points: PfProjectionPoint[];
  finalValue: number;
  finalPutIn: number;
  finalInterest: number;
}

/**
 * "If you keep going": the same EPFO maths run forward from today for
 * `years`, with the latest monthly contribution, raised by `hikePct` every
 * April, at `rate` for every future year.
 */
export function projectPf(
  state: PfState,
  from: string,
  monthly: { employee: number; employer: number },
  rate: number,
  years: number,
  hikePct: number,
): PfProjection {
  let emp = state.employee, er = state.employer, accEmp = state.accruedEmployee, accEr = state.accruedEmployer;
  let cEmp = monthly.employee, cEr = monthly.employer;
  let putIn = 0;
  const startValue = emp + er + accEmp + accEr;
  const points: PfProjectionPoint[] = [{ month: from, value: r2(startValue), putIn: 0 }];
  let month = from;
  for (let i = 0; i < Math.round(years * 12); i++) {
    month = addMonths(month, 1);
    if (month.slice(5, 7) === "04" && i > 0) {
      cEmp *= 1 + hikePct / 100;
      cEr *= 1 + hikePct / 100;
    }
    accEmp += (emp * rate) / 1200;
    accEr += (er * rate) / 1200;
    emp += cEmp;
    er += cEr;
    putIn += cEmp + cEr;
    if (month.slice(5, 7) === "03") {
      emp += accEmp; er += accEr; accEmp = 0; accEr = 0;
    }
    if (month.slice(5, 7) === "04") points.push({ month, value: r2(emp + er + accEmp + accEr), putIn: r2(putIn) });
  }
  const finalValue = r2(emp + er + accEmp + accEr);
  if (points[points.length - 1].month !== month) points.push({ month, value: finalValue, putIn: r2(putIn) });
  return { points, finalValue, finalPutIn: r2(putIn), finalInterest: r2(finalValue - startValue - putIn) };
}

/** PF's share of Net Worth: one row a month, valued with interest earned so far. */
export function pfNetWorth(ledger: PfLedger) {
  let running = 0;
  const rows = ledger.months.map((m) => {
    const added = m.broughtIn + m.employee + m.employer;
    running += added - m.withdrawal;
    return {
      entry: { month: m.month, amount_added: r2(added), withdrawal: m.withdrawal, current_value: m.value },
      cumulativeInvested: r2(running),
    };
  });
  const latest = rows[rows.length - 1];
  const invested = latest?.cumulativeInvested ?? null;
  const value = latest?.entry.current_value ?? null;
  return {
    dashboard: {
      latestMonth: latest?.entry.month ?? null,
      totalInvested: invested,
      currentValue: value,
      gainAbs: invested !== null && value !== null ? r2(value - invested) : null,
      gainPct: invested && value !== null && invested > 0 ? ((value - invested) / invested) * 100 : null,
      xirrPct: null,
    },
    rows,
  };
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])(-01)?$/;
const KINDS: PfEntryKind[] = ["contribution", "withdrawal", "opening_balance"];

function amount(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) && n >= 0 && n < 1e11 ? Math.round(n * 100) / 100 : null;
}

/** Checks a request body. Returns the rows to save (one per repeated month) or an error message. */
export function parsePfEntryInput(body: unknown, allowRepeat: boolean): PfEntryInput[] | string {
  if (!body || typeof body !== "object") return "Invalid request.";
  const b = body as Record<string, unknown>;
  if (typeof b.month !== "string" || !MONTH_RE.test(b.month)) return "Pick a month.";
  const month = b.month.slice(0, 7) + "-01";
  if (!KINDS.includes(b.kind as PfEntryKind)) return "Pick what this entry is.";
  const kind = b.kind as PfEntryKind;
  const employee = amount(b.employee_amount);
  const employer = amount(b.employer_amount);
  const withdrawal = amount(b.withdrawal_amount);
  if (employee === null || employer === null || withdrawal === null) return "Amounts must be zero or more.";
  const note = typeof b.note === "string" && b.note.trim() ? b.note.trim().slice(0, 300) : null;

  let row: PfEntryInput;
  if (kind === "withdrawal") {
    if (withdrawal <= 0) return "Enter how much was withdrawn.";
    row = { month, kind, employee_amount: 0, employer_amount: 0, withdrawal_amount: withdrawal, note };
  } else {
    if (employee + employer <= 0) return "Enter your share, the company's share, or both.";
    row = { month, kind, employee_amount: employee, employer_amount: employer, withdrawal_amount: 0, note };
  }

  const repeat = b.repeat_months === undefined ? 1 : Number(b.repeat_months);
  if (!Number.isInteger(repeat) || repeat < 1 || repeat > 120) return "Repeat must be 1 to 120 months.";
  if (repeat > 1 && (!allowRepeat || kind !== "contribution")) return "Only new monthly contributions can repeat.";
  return Array.from({ length: repeat }, (_, i) => ({ ...row, month: addMonths(month, i) }));
}

/** Checks the rate editor's body: [{ fy_start, rate_pct | null }]. */
export function parsePfRatesInput(body: unknown): Array<{ fy_start: number; rate_pct: number | null }> | string {
  const list = (body as { rates?: unknown } | null)?.rates;
  if (!Array.isArray(list) || list.length > 100) return "Invalid request.";
  const out: Array<{ fy_start: number; rate_pct: number | null }> = [];
  for (const item of list) {
    const fy = Number((item as Record<string, unknown>)?.fy_start);
    const raw = (item as Record<string, unknown>)?.rate_pct;
    if (!Number.isInteger(fy) || fy < 1950 || fy > 2200) return "Invalid year.";
    if (raw === null || raw === "" || raw === undefined) {
      out.push({ fy_start: fy, rate_pct: null });
      continue;
    }
    const rate = Number(raw);
    if (!Number.isFinite(rate) || rate < 0 || rate > 30) return "Rates must be between 0 and 30%.";
    out.push({ fy_start: fy, rate_pct: rate });
  }
  return out;
}
