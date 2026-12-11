/**
 * Pure math for the combined "Net Worth" view (DECISIONS.md): every
 * Mutual Fund profile (every family member) plus NPS, pooled into one
 * consolidated picture. No I/O - takes already-built per-entity
 * dashboards/rows (from `buildMutualFundView`/`buildNpsView`) as input,
 * so it never re-derives anything those already computed.
 *
 * `NetWorthEntity` only requires the structural shape shared by
 * `MutualFundDashboard`/`NpsDashboard` and `MutualFundEntryView`/
 * `NpsEntryView` - deliberately not importing either type, so this stays
 * decoupled from which tracker an entity actually came from.
 */

import { computeXirr, daysSinceEpoch, type CashFlow } from "./xirr";
import {
  computeSafeSwpMonthly,
  computeSafeSwpSustainYears,
  periodChange,
  shiftMonth,
  type PeriodChange,
  type SafeSwpSustainProjection,
} from "./mutual-fund-stats";

export type NetWorthEntityKind = "mutual_fund" | "nps" | "zerodha" | "provident_fund";

/** Short tag shown next to an entity's name. */
export function netWorthKindLabel(kind: NetWorthEntityKind): string {
  return kind === "mutual_fund" ? "Mutual Fund" : kind === "nps" ? "NPS" : kind === "provident_fund" ? "EPF" : "start of year";
}

interface NetWorthDashboardLike {
  latestMonth: string | null;
  totalInvested: number | null;
  currentValue: number | null;
  gainAbs: number | null;
  gainPct: number | null;
  xirrPct: number | null;
}

interface NetWorthRowLike {
  entry: {
    month: string;
    amount_added: number;
    withdrawal: number;
    current_value: number;
  };
  cumulativeInvested: number;
}

export interface NetWorthEntity {
  name: string;
  kind: NetWorthEntityKind;
  dashboard: NetWorthDashboardLike;
  /** Oldest first - same ordering `buildMutualFundView`/`buildNpsView` already produce. */
  rows: NetWorthRowLike[];
  /** Where clicking this entity's name in the breakdown table should go - that profile's Mutual Funds page, or NPS. */
  href: string;
  /** Zerodha only: which account (US amounts are already converted to rupees). */
  market?: "IN" | "US";
}

export interface NetWorthBreakdownRow {
  name: string;
  kind: NetWorthEntityKind;
  currentValue: number;
  invested: number;
  gainAbs: number;
  gainPct: number | null;
  xirrPct: number | null;
  href: string;
  market?: "IN" | "US";
}

export interface NetWorthDashboard {
  currentValue: number;
  totalInvested: number;
  gainAbs: number;
  /** Null when totalInvested is 0 - nothing to divide by yet. */
  gainPct: number | null;
  /**
   * Pooled XIRR across every entity's entire cash-flow history, solved
   * from ONE combined flow list, never an average of the individual
   * entities' own XIRRs (that would ignore how much capital and timing
   * each one actually represents). Every entity's own contribution/
   * withdrawal flows go in at their own dates; the combined terminal
   * value is a single flow, dated at the latest month any entity has an
   * entry for, equal to the sum of every entity's own latest known
   * current_value as of that month (forward-filled for an entity whose
   * own latest entry is earlier - it still holds that value, it just
   * hasn't been re-entered yet this month). Null under the same
   * conditions `computeXirr` already returns null for (e.g. only one
   * entity, one month old, invested and valued the same day).
   */
  xirrPct: number | null;
  /** The latest month any entity has an entry for - null only when nothing has been entered anywhere yet. */
  latestMonth: string | null;
  /** 4% of the combined currentValue per year, as a monthly amount - same classic 4% rule each tracker already shows. */
  safeSwpMonthly: number;
  /** How many years that Safe SWP amount (frozen at today's figure) would sustain the combined corpus, projected at the combined XIRR - see `computeSafeSwpSustainYears`. */
  safeSwpSustain: SafeSwpSustainProjection;
  /**
   * How much the WHOLE combined portfolio (every Mutual Fund profile +
   * NPS) changed vs one calendar month/year before latestMonth. Unlike
   * each entity's own `vsLastMonth`/`vsLastYear` (which require an EXACT
   * entry for that entity at that exact prior month, else null), this
   * pools each entity's forward-filled value at that date - an entity
   * that hasn't re-entered this specific month yet still holds its last
   * known value, same convention as `computeNetWorthWealthSeries`'s chart
   * series and the terminal-value calc above. Null only when NO entity
   * had any entry at all as of that comparison date (nothing to compare
   * against yet) - an entity that simply hadn't started yet (e.g. US
   * Trading Capital opened mid-year) correctly contributes 0 to that
   * earlier total rather than being excluded, since that's a real part of
   * how the combined portfolio grew.
   */
  vsLastMonth: PeriodChange | null;
  vsLastYear: PeriodChange | null;
  /**
   * How much the combined PROFIT/LOSS itself (gainAbs: currentValue minus
   * totalInvested) changed vs one month/year before latestMonth - distinct
   * from `vsLastMonth`/`vsLastYear` above, which track the raw portfolio
   * VALUE. A value increase driven by a fresh contribution isn't the same
   * as an increase in actual investment performance - e.g. adding ₹50,000
   * this month while the value rises ₹60,000 is only ₹10,000 of real
   * profit growth, not ₹60,000. Computed the same forward-filled,
   * pooled-across-every-entity way as `vsLastMonth`/`vsLastYear` (see
   * `combinedInvestedAndValueAtOrBefore`), comparing (value - invested) at
   * each date rather than value alone. Null under the same "nothing to
   * compare against yet" condition.
   */
  gainVsLastMonth: PeriodChange | null;
  gainVsLastYear: PeriodChange | null;
}

export interface NetWorthWealthPoint {
  month: string;
  invested: number;
  value: number;
}

export interface NetWorthView {
  dashboard: NetWorthDashboard;
  /** Same order entities were passed in. */
  breakdown: NetWorthBreakdownRow[];
  /** Union of every entity's months, oldest first. */
  chartPoints: NetWorthWealthPoint[];
}

function latestRowAtOrBefore(rows: NetWorthRowLike[], month: string): NetWorthRowLike | undefined {
  // `rows` is already ascending by month (guaranteed by buildMutualFundView/
  // buildNpsView), so the last element still <= month is simply the last
  // match in a plain filter - no re-sort needed.
  const atOrBefore = rows.filter((r) => r.entry.month <= month);
  return atOrBefore[atOrBefore.length - 1];
}

/**
 * Sum of every entity's forward-filled `current_value`/`cumulativeInvested`
 * as of `month` - an entity with no entry at or before `month` contributes
 * 0 to both (it genuinely didn't hold anything yet, e.g. not opened yet),
 * UNLESS *no* entity has any entry at or before `month`, in which case
 * there's nothing to compare against at all and this returns null.
 */
function combinedInvestedAndValueAtOrBefore(
  entities: NetWorthEntity[],
  month: string,
): { invested: number; value: number } | null {
  let anyData = false;
  let invested = 0;
  let value = 0;
  for (const e of entities) {
    const row = latestRowAtOrBefore(e.rows, month);
    if (row) {
      anyData = true;
      invested += row.cumulativeInvested;
      value += row.entry.current_value;
    }
  }
  return anyData ? { invested, value } : null;
}

/**
 * Like `periodChange`, but for comparing two GAIN (profit/loss) figures
 * rather than two values - a gain can legitimately be negative, so
 * `periodChange`'s percent math (no positive-base guard, since every
 * other caller only ever passes a value that's always >= 0) would invert
 * the sign whenever the comparison period's gain was itself a loss. Same
 * "null when the base isn't positive" discipline this file's own
 * `gainPct` already uses, applied here too.
 */
function gainPeriodChange(currentGain: number, pastGain: number): PeriodChange {
  return {
    valueChangeAbs: currentGain - pastGain,
    valueChangePct: pastGain > 0 ? ((currentGain - pastGain) / pastGain) * 100 : null,
  };
}

export function computeNetWorthDashboard(entities: NetWorthEntity[]): NetWorthDashboard {
  const withEntries = entities.filter((e) => e.dashboard.latestMonth !== null);
  if (withEntries.length === 0) {
    return {
      currentValue: 0,
      totalInvested: 0,
      gainAbs: 0,
      gainPct: null,
      xirrPct: null,
      latestMonth: null,
      safeSwpMonthly: 0,
      safeSwpSustain: { status: "no_capital" },
      vsLastMonth: null,
      vsLastYear: null,
      gainVsLastMonth: null,
      gainVsLastYear: null,
    };
  }

  const currentValue = withEntries.reduce((sum, e) => sum + (e.dashboard.currentValue ?? 0), 0);
  const totalInvested = withEntries.reduce((sum, e) => sum + (e.dashboard.totalInvested ?? 0), 0);
  const gainAbs = currentValue - totalInvested;
  // "% return on capital" is only meaningful against a POSITIVE net
  // invested base - at 0 it's undefined, and if withdrawals have pushed it
  // negative, dividing by a negative base inverts the sign (a real gain
  // would show as a large negative %). Null in both cases, never a
  // guessed/inverted number - same fix as the per-entity dashboards this pools.
  const gainPct = totalInvested > 0 ? (gainAbs / totalInvested) * 100 : null;

  const terminalMonth = withEntries.reduce(
    (latest, e) => (e.dashboard.latestMonth! > latest ? e.dashboard.latestMonth! : latest),
    withEntries[0].dashboard.latestMonth!,
  );

  const flows: CashFlow[] = [];
  for (const entity of withEntries) {
    for (const row of entity.rows) {
      flows.push({ days: daysSinceEpoch(row.entry.month), amount: row.entry.withdrawal - row.entry.amount_added });
    }
  }
  const terminalValue = withEntries.reduce((sum, e) => {
    const last = latestRowAtOrBefore(e.rows, terminalMonth);
    return sum + (last ? last.entry.current_value : 0);
  }, 0);
  flows.push({ days: daysSinceEpoch(terminalMonth), amount: terminalValue });

  const rate = computeXirr(flows);
  const xirrPct = rate !== null ? rate * 100 : null;

  const lastMonth = combinedInvestedAndValueAtOrBefore(withEntries, shiftMonth(terminalMonth, -1));
  const lastYear = combinedInvestedAndValueAtOrBefore(withEntries, shiftMonth(terminalMonth, -12));

  return {
    currentValue,
    totalInvested,
    gainAbs,
    gainPct,
    xirrPct,
    latestMonth: terminalMonth,
    safeSwpMonthly: computeSafeSwpMonthly(currentValue),
    safeSwpSustain: computeSafeSwpSustainYears(currentValue, xirrPct),
    vsLastMonth: lastMonth !== null ? periodChange(currentValue, lastMonth.value) : null,
    vsLastYear: lastYear !== null ? periodChange(currentValue, lastYear.value) : null,
    gainVsLastMonth: lastMonth !== null ? gainPeriodChange(gainAbs, lastMonth.value - lastMonth.invested) : null,
    gainVsLastYear: lastYear !== null ? gainPeriodChange(gainAbs, lastYear.value - lastYear.invested) : null,
  };
}

export function computeNetWorthBreakdown(entities: NetWorthEntity[]): NetWorthBreakdownRow[] {
  return entities.map((e) => ({
    name: e.name,
    kind: e.kind,
    currentValue: e.dashboard.currentValue ?? 0,
    invested: e.dashboard.totalInvested ?? 0,
    gainAbs: e.dashboard.gainAbs ?? 0,
    gainPct: e.dashboard.gainPct,
    xirrPct: e.dashboard.xirrPct,
    href: e.href,
    ...(e.market ? { market: e.market } : {}),
  }));
}

/**
 * Combined "wealth growth" chart data: the union of every entity's
 * months, each entity's invested/value forward-filled to its own latest
 * known figures as of that month (NOT zero-filled) - a profile with no
 * entry yet that month still holds whatever it was last valued at, so
 * zero-filling would put a false dip in the combined line every time one
 * entity's entry lands a little later than another's.
 */
export function computeNetWorthWealthSeries(entities: NetWorthEntity[]): NetWorthWealthPoint[] {
  const months = new Set<string>();
  for (const e of entities) for (const r of e.rows) months.add(r.entry.month);
  const sortedMonths = Array.from(months).sort();

  return sortedMonths.map((month) => {
    let invested = 0;
    let value = 0;
    for (const e of entities) {
      const last = latestRowAtOrBefore(e.rows, month);
      if (last) {
        invested += last.cumulativeInvested;
        value += last.entry.current_value;
      }
    }
    return { month, invested, value };
  });
}

export function computeNetWorthView(entities: NetWorthEntity[]): NetWorthView {
  return {
    dashboard: computeNetWorthDashboard(entities),
    breakdown: computeNetWorthBreakdown(entities),
    chartPoints: computeNetWorthWealthSeries(entities),
  };
}

/* ------------------------------------------------------------------ */
/* Net Worth page redesign (DECISIONS.md, "Net Worth redesign"):       */
/* asset classes, what moved this month, and year by year.            */
/* ------------------------------------------------------------------ */

export type NetWorthClassId = "mutual_fund" | "nps" | "provident_fund" | "zerodha_in" | "zerodha_us";

export function netWorthClassId(e: { kind: NetWorthEntityKind; market?: "IN" | "US" }): NetWorthClassId {
  if (e.kind === "zerodha") return e.market === "US" ? "zerodha_us" : "zerodha_in";
  return e.kind;
}

/** How much one entity moved between `monthsBack` months before the combined latest month and that month. */
export interface EntityMove {
  /** Change in value. */
  value: number;
  /** Change in profit/loss only (value minus money in) - the part the markets did. */
  market: number;
}

/**
 * Each entity's move since `monthsBack` months before the combined latest
 * month, forward-filled the same way as `vsLastMonth` - so the moves add
 * up exactly to the combined `vsLastMonth`/`gainVsLastMonth` (or the
 * yearly pair). An entity with nothing at the earlier date counts from 0.
 * Null for every entity when nothing at all existed back then (same
 * "nothing to compare against" rule as the combined figure).
 */
export function entityMoves(entities: NetWorthEntity[], monthsBack: number): Array<EntityMove | null> {
  const withEntries = entities.filter((e) => e.dashboard.latestMonth !== null);
  if (withEntries.length === 0) return entities.map(() => null);
  const terminal = withEntries.reduce((t, e) => (e.dashboard.latestMonth! > t ? e.dashboard.latestMonth! : t), withEntries[0].dashboard.latestMonth!);
  const past = shiftMonth(terminal, -monthsBack);
  if (combinedInvestedAndValueAtOrBefore(withEntries, past) === null) return entities.map(() => null);
  return entities.map((e) => {
    if (e.dashboard.latestMonth === null) return null;
    const now = latestRowAtOrBefore(e.rows, terminal);
    const then = latestRowAtOrBefore(e.rows, past);
    const vNow = now?.entry.current_value ?? 0;
    const iNow = now?.cumulativeInvested ?? 0;
    const vThen = then?.entry.current_value ?? 0;
    const iThen = then?.cumulativeInvested ?? 0;
    return { value: vNow - vThen, market: vNow - iNow - (vThen - iThen) };
  });
}

export interface NetWorthClass {
  id: NetWorthClassId;
  /** The holdings in this class, same order as passed in (one per family member for mutual funds). */
  members: Array<NetWorthBreakdownRow & { month: EntityMove | null }>;
  currentValue: number;
  invested: number;
  gainAbs: number;
  gainPct: number | null;
  /** Mutual funds: pooled across every profile's own cash flows; otherwise the holding's own XIRR (null where it is not tracked). */
  xirrPct: number | null;
  /** Share of the combined value, 0-100. */
  sharePct: number;
  month: EntityMove | null;
  year: EntityMove | null;
  /** Value at each month (forward-filled), oldest first - for a small trend line. */
  trend: number[];
}

function sumMoves(moves: Array<EntityMove | null>): EntityMove | null {
  if (moves.every((m) => m === null)) return null;
  return moves.reduce<EntityMove>((s, m) => ({ value: s.value + (m?.value ?? 0), market: s.market + (m?.market ?? 0) }), { value: 0, market: 0 });
}

const CLASS_ORDER: NetWorthClassId[] = ["mutual_fund", "nps", "provident_fund", "zerodha_in", "zerodha_us"];

/** Groups the entities into kinds of savings (all family mutual funds together), biggest first. */
export function computeNetWorthClasses(entities: NetWorthEntity[]): NetWorthClass[] {
  const live = entities.filter((e) => e.dashboard.latestMonth !== null);
  const total = live.reduce((s, e) => s + (e.dashboard.currentValue ?? 0), 0);
  const month = entityMoves(live, 1);
  const year = entityMoves(live, 12);
  const rows = computeNetWorthBreakdown(live);
  const classes: NetWorthClass[] = [];
  for (const id of CLASS_ORDER) {
    const idx = live.map((e, i) => (netWorthClassId(e) === id ? i : -1)).filter((i) => i >= 0);
    if (idx.length === 0) continue;
    const subset = idx.map((i) => live[i]);
    const currentValue = subset.reduce((s, e) => s + (e.dashboard.currentValue ?? 0), 0);
    const invested = subset.reduce((s, e) => s + (e.dashboard.totalInvested ?? 0), 0);
    const gainAbs = currentValue - invested;
    classes.push({
      id,
      members: idx.map((i) => ({ ...rows[i], month: month[i] })),
      currentValue,
      invested,
      gainAbs,
      gainPct: invested > 0 ? (gainAbs / invested) * 100 : null,
      xirrPct: id === "mutual_fund" && subset.length > 1 ? computeNetWorthDashboard(subset).xirrPct : subset[0].dashboard.xirrPct,
      sharePct: total > 0 ? (currentValue / total) * 100 : 0,
      month: sumMoves(idx.map((i) => month[i])),
      year: sumMoves(idx.map((i) => year[i])),
      trend: computeNetWorthWealthSeries(subset).map((p) => p.value),
    });
  }
  return classes.sort((a, b) => b.currentValue - a.currentValue);
}

export interface NetWorthYear {
  year: number;
  /** Value at the last month of that year we have (for the current year: the latest month). */
  endValue: number;
  endInvested: number;
  /** Change since the end of the year before (from 0 for the first year). */
  change: number;
  /** Of that change: new money in minus money taken out. */
  added: number;
  /** Of that change: what the markets did. */
  market: number;
  /** Null for the first year (nothing to compare against). */
  changePct: number | null;
}

/** Year-end values from the combined monthly series, oldest first. */
export function netWorthByYear(points: NetWorthWealthPoint[]): NetWorthYear[] {
  const lastOfYear = new Map<number, NetWorthWealthPoint>();
  for (const p of points) lastOfYear.set(Number(p.month.slice(0, 4)), p);
  const years = Array.from(lastOfYear.keys()).sort((a, b) => a - b);
  let prev: NetWorthWealthPoint | null = null;
  return years.map((year) => {
    const p = lastOfYear.get(year)!;
    const change = p.value - (prev?.value ?? 0);
    const added = p.invested - (prev?.invested ?? 0);
    const row: NetWorthYear = {
      year,
      endValue: p.value,
      endInvested: p.invested,
      change,
      added,
      market: change - added,
      changePct: prev && prev.value > 0 ? (change / prev.value) * 100 : null,
    };
    prev = p;
    return row;
  });
}
