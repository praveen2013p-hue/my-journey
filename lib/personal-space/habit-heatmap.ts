/**
 * Pure helpers for the Habits tab's heatmap (GitHub-contributions style)
 * and "today" ring. No I/O; `todayIso` is passed in so tests can pin it.
 */

import { addDaysIso } from "./dates";

export interface HeatCell {
  date: string;
  /** 0 = not done, 1 = done; -1 = in the future (rendered blank). */
  level: number;
}

/**
 * `weeks` columns of 7 days (Monday at the top), ending with the week that
 * contains today. A weekly habit's completion (keyed by that week's
 * Monday) lights the whole column.
 */
export function buildHeatmap(
  completedKeys: Iterable<string>,
  todayIso: string,
  weeks: number,
  frequency: "daily" | "weekly",
): HeatCell[][] {
  const done = new Set(completedKeys);
  const today = new Date(`${todayIso}T00:00:00Z`);
  const dow = (today.getUTCDay() + 6) % 7; // 0 = Monday
  const thisMonday = addDaysIso(todayIso, -dow);
  const firstMonday = addDaysIso(thisMonday, -7 * (weeks - 1));
  const columns: HeatCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const monday = addDaysIso(firstMonday, 7 * w);
    const col: HeatCell[] = [];
    for (let d = 0; d < 7; d++) {
      const date = addDaysIso(monday, d);
      const isDone = frequency === "daily" ? done.has(date) : done.has(monday);
      col.push({ date, level: date > todayIso ? -1 : isDone ? 1 : 0 });
    }
    columns.push(col);
  }
  return columns;
}

/** Kept-rate per weekday (Mon..Sun) over the given daily completions since `sinceIso`. */
export function weekdayRates(completedKeys: Iterable<string>, sinceIso: string, todayIso: string): number[] {
  const done = new Set(completedKeys);
  const kept = [0, 0, 0, 0, 0, 0, 0];
  const total = [0, 0, 0, 0, 0, 0, 0];
  for (let d = sinceIso; d <= todayIso; d = addDaysIso(d, 1)) {
    const dow = (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7;
    total[dow]++;
    if (done.has(d)) kept[dow]++;
  }
  return kept.map((k, i) => (total[i] ? k / total[i] : 0));
}
