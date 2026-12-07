/**
 * Pure math for the Habits tab (Personal Space, direct ask: "your
 * habit... type plan") - no I/O, so it's unit-testable without a database.
 * A "period" is a calendar day for a daily habit, or the Monday of its
 * ISO week for a weekly one - `periodKeyFor` is the single place that
 * decides which.
 */

import type { HabitFrequency, HabitRow } from "./db/schema-types";

function toDateUtc(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

function formatDateUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDaysUtc(iso: string, days: number): string {
  const d = toDateUtc(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return formatDateUtc(d);
}

/** Monday of the ISO week containing this date, yyyy-mm-dd. */
export function weekKeyFor(dateIso: string): string {
  const d = toDateUtc(dateIso);
  const day = d.getUTCDay(); // 0 = Sunday .. 6 = Saturday
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diffToMonday);
  return formatDateUtc(d);
}

/** The period key a given calendar date falls into, for a habit's frequency. */
export function periodKeyFor(dateIso: string, frequency: HabitFrequency): string {
  return frequency === "daily" ? dateIso : weekKeyFor(dateIso);
}

function periodStep(frequency: HabitFrequency): number {
  return frequency === "daily" ? 1 : 7;
}

/** `count` period keys ending at (and including) `fromPeriodKey`, oldest first. */
function periodsBack(frequency: HabitFrequency, fromPeriodKey: string, count: number): string[] {
  const step = periodStep(frequency);
  const out: string[] = [];
  let cur = fromPeriodKey;
  for (let i = 0; i < count; i++) {
    out.unshift(cur);
    cur = addDaysUtc(cur, -step);
  }
  return out;
}

export interface HabitStats {
  currentStreak: number;
  bestStreak: number;
  /** % of applicable periods completed in a recent window (last 30 days for daily, last 4 weeks for weekly) - null only if the habit has no applicable periods yet (created after today, which shouldn't happen in practice). */
  completionRatePct: number | null;
  doneThisPeriod: boolean;
  currentPeriodKey: string;
}

/**
 * `completedPeriodKeys` need not be sorted or deduplicated - a Set handles
 * both. `todayIso` is passed in (not read from `Date.now()`) so this stays
 * pure and testable with a fixed "today".
 */
export function computeHabitStats(habit: HabitRow, completedPeriodKeys: string[], todayIso: string): HabitStats {
  const completed = new Set(completedPeriodKeys);
  const step = periodStep(habit.frequency);
  const currentPeriodKey = periodKeyFor(todayIso, habit.frequency);
  const doneThisPeriod = completed.has(currentPeriodKey);

  // Walk backward from the current period; if it isn't done yet, start
  // from the PREVIOUS one instead - a still-open today/this-week
  // shouldn't zero out an otherwise-intact streak.
  let cursor = doneThisPeriod ? currentPeriodKey : addDaysUtc(currentPeriodKey, -step);
  let currentStreak = 0;
  while (completed.has(cursor)) {
    currentStreak++;
    cursor = addDaysUtc(cursor, -step);
  }

  // Longest run anywhere in the history, not just ending today.
  const sorted = [...completed].sort();
  let bestStreak = 0;
  let run = 0;
  let prev: string | null = null;
  for (const key of sorted) {
    run = prev !== null && addDaysUtc(prev, step) === key ? run + 1 : 1;
    bestStreak = Math.max(bestStreak, run);
    prev = key;
  }

  const windowCount = habit.frequency === "daily" ? 30 : 4;
  const window = periodsBack(habit.frequency, currentPeriodKey, windowCount);
  const createdPeriodKey = periodKeyFor(habit.created_at.slice(0, 10), habit.frequency);
  const applicableWindow = window.filter((k) => k >= createdPeriodKey);
  const completionRatePct =
    applicableWindow.length > 0
      ? (applicableWindow.filter((k) => completed.has(k)).length / applicableWindow.length) * 100
      : null;

  return { currentStreak, bestStreak, completionRatePct, doneThisPeriod, currentPeriodKey };
}
