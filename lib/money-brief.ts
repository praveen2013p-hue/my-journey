/**
 * Daily "money brief" on the Dashboard: pure helpers that turn data the
 * page already loads into what needs a look today. No database reads.
 */

import { compactInr } from "./format-compact-inr";

export interface BriefAttention {
  id: string;
  /** red = overdue or due within 3 days, amber = within 7 days, neutral = FYI. */
  tone: "red" | "amber" | "neutral";
  text: string;
  detail: string;
  href: string;
}

export interface BriefVaultInput {
  id: string;
  title: string;
  institution: string;
  daysUntilDue: number;
}

export interface BriefAgendaInput {
  id: string;
  title: string;
  what: string;
  days: number;
}

function when(days: number): string {
  if (days < 0) return `${-days}d overdue`;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `in ${days}d`;
}

function toneFor(days: number): BriefAttention["tone"] {
  return days <= 3 ? "red" : days <= 7 ? "amber" : "neutral";
}

/** "2026-12" for an IST date key like "2026-12-18". */
export function monthOf(dateKey: string): string {
  return dateKey.slice(0, 7);
}

/**
 * What needs attention today, most urgent first: Family Vault dues and
 * dated Personal Space items within a week (or overdue), plus a nudge to
 * log this month's Net Worth numbers (and SIP) when the latest month saved
 * is an earlier one.
 */
export function buildAttention(input: {
  vault: BriefVaultInput[];
  agenda: BriefAgendaInput[];
  latestNetWorthMonth: string | null;
  monthlySip: number;
  todayKey: string;
  limit?: number;
}): BriefAttention[] {
  const items: Array<{ days: number; item: BriefAttention }> = [];
  for (const v of input.vault) {
    if (v.daysUntilDue > 7) continue;
    items.push({
      days: v.daysUntilDue,
      item: { id: `v-${v.id}`, tone: toneFor(v.daysUntilDue), text: v.title, detail: `${v.institution} · ${when(v.daysUntilDue)}`, href: "/vault" },
    });
  }
  for (const a of input.agenda) {
    if (a.days > 7) continue;
    items.push({
      days: a.days,
      item: { id: `a-${a.id}`, tone: toneFor(a.days), text: a.title, detail: `${a.what} · ${when(a.days)}`, href: "/personal-space" },
    });
  }
  items.sort((x, y) => x.days - y.days);
  const out: BriefAttention[] = items.map((x) => x.item);
  // The month can arrive as "2026-11" or "2026-11-01".
  const latest = input.latestNetWorthMonth?.slice(0, 7) ?? null;
  if (latest && latest < monthOf(input.todayKey)) {
    out.push({
      id: "nw-month",
      tone: "neutral",
      text: "Add this month to Net Worth",
      detail:
        input.monthlySip > 0
          ? `Latest saved: ${latest} · SIP ${compactInr(input.monthlySip)} a month`
          : `Latest saved: ${latest}`,
      href: "/net-worth",
    });
  }
  return out.slice(0, input.limit ?? 5);
}

export interface NetWorthDelta {
  label: string;
  abs: number;
  pct: number | null;
}

/**
 * Net Worth is saved month by month, so the honest changes are "vs last
 * month" and "vs 3 months ago" - there are no daily snapshots to compare.
 */
export function netWorthDeltas(points: Array<{ month: string; value: number }>): NetWorthDelta[] {
  if (points.length < 2) return [];
  const last = points[points.length - 1];
  const out: NetWorthDelta[] = [];
  for (const [back, label] of [
    [1, "vs last month"],
    [3, "vs 3 months ago"],
  ] as const) {
    const prev = points[points.length - 1 - back];
    if (!prev || prev.value <= 0) continue;
    out.push({ label, abs: last.value - prev.value, pct: ((last.value - prev.value) / prev.value) * 100 });
  }
  return out;
}

/** "₹1.2 L" / "$1.5K", signed. Carries the currency symbol so Privacy mode masks it. */
export function briefMoney(market: "IN" | "US", n: number): string {
  if (market === "IN") return compactInr(n);
  const a = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  return a >= 1e6 ? `${sign}$${(a / 1e6).toFixed(2)}M` : a >= 1e3 ? `${sign}$${(a / 1e3).toFixed(1)}K` : `${sign}$${Math.round(a)}`;
}

/** Items received within the last `hours` (default 24). Reads the clock, so keep it out of components. */
export function receivedWithin<T extends { receivedAt: string }>(items: T[], hours = 24, now = Date.now()): T[] {
  const cutoff = now - hours * 3600_000;
  return items.filter((i) => new Date(i.receivedAt).getTime() >= cutoff);
}
