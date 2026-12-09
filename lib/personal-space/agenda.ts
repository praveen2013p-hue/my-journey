import type { LifeEntryCategory, LifeEntryRow } from "@/lib/db/schema-types";

/*
 * The Home "Coming up" agenda: every dated thing across Personal Space,
 * in date order. Trips use their start date (or, while under way, their
 * return date); everything else uses target_date. Done items are skipped.
 */

export type AgendaGroup = "overdue" | "today" | "week" | "month" | "later";

export const AGENDA_GROUP_LABELS: Record<AgendaGroup, string> = {
  overdue: "Overdue",
  today: "Today",
  week: "This week",
  month: "This month",
  later: "Later",
};

export interface AgendaItem {
  id: string;
  category: LifeEntryCategory;
  title: string;
  /** What the date means: "Trip starts", "Target date"... */
  what: string;
  /** Extra context: destination, goal type, life area. */
  sub: string | null;
  date: string;
  days: number;
  group: AgendaGroup;
}

const WHAT: Record<LifeEntryCategory, string> = {
  travel: "Trip starts",
  wishlist: "Want it by",
  dream: "Dream target",
  life: "Journal date",
  things_to_experience: "Do it by",
  financial_plan: "Goal deadline",
  next_action: "Due",
};

export function daysBetween(fromIso: string, toIso: string): number {
  const a = Date.UTC(
    +fromIso.slice(0, 4),
    +fromIso.slice(5, 7) - 1,
    +fromIso.slice(8, 10),
  );
  const b = Date.UTC(
    +toIso.slice(0, 4),
    +toIso.slice(5, 7) - 1,
    +toIso.slice(8, 10),
  );
  return Math.round((b - a) / 86_400_000);
}

export function agendaGroup(days: number): AgendaGroup {
  if (days < 0) return "overdue";
  if (days === 0) return "today";
  if (days <= 7) return "week";
  if (days <= 31) return "month";
  return "later";
}

export function buildAgenda(
  byCategory: Partial<Record<LifeEntryCategory, LifeEntryRow[]>>,
  todayIso: string,
): AgendaItem[] {
  const items: AgendaItem[] = [];
  for (const [category, entries] of Object.entries(byCategory) as Array<
    [LifeEntryCategory, LifeEntryRow[]]
  >) {
    if (category === "life") continue; // journal posts are memories, not plans
    for (const e of entries ?? []) {
      if (e.done) continue;
      let date: string | null;
      let what = WHAT[category];
      if (category === "travel") {
        date = e.start_date;
        // A trip already under way shows its return date instead.
        if (date && date < todayIso && e.end_date && e.end_date >= todayIso) {
          date = e.end_date;
          what = "Trip ends";
        } else if (date && date < todayIso) {
          continue; // a past trip is a memory, not overdue
        }
      } else {
        date = e.target_date;
      }
      if (!date) continue;
      const days = daysBetween(todayIso, date);
      items.push({
        id: e.id,
        category,
        title: e.title,
        what,
        sub: category === "travel" ? e.location : e.category_tag,
        date,
        days,
        group: agendaGroup(days),
      });
    }
  }
  return items.sort(
    (a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title),
  );
}

/** Groups in display order, empty groups dropped. */
export function groupAgenda(
  items: AgendaItem[],
): Array<[AgendaGroup, AgendaItem[]]> {
  const order: AgendaGroup[] = ["overdue", "today", "week", "month", "later"];
  return order
    .map(
      (g) =>
        [g, items.filter((i) => i.group === g)] as [AgendaGroup, AgendaItem[]],
    )
    .filter(([, list]) => list.length > 0);
}

/** "in 3 days", "tomorrow", "2 days ago"... */
export function relativeDays(days: number): string {
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  if (days < 0) return `${-days} days ago`;
  if (days < 60) return `in ${days} days`;
  const months = Math.round(days / 30.4);
  return months < 24
    ? `in ${months} months`
    : `in ${Math.round(days / 365)} years`;
}
