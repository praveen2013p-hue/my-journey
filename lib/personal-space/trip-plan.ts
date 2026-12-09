/**
 * Structured day-by-day trip plan (transport with mode/time/fare, stays,
 * activities, food), kept as JSON at the end of the trip's `note` after a
 * marker line, so no migration is needed. Text before the marker stays the
 * trip's free-form notes. Pure functions only.
 */

export const PLAN_MARKER = "---trip-plan---";

export type ItemKind = "transport" | "activity" | "food" | "other";
export type TransportMode = "flight" | "train" | "bus" | "car" | "cab" | "ferry" | "bike" | "metro" | "walk";

export const TRANSPORT_MODES: Array<{ mode: TransportMode; icon: string; label: string }> = [
  { mode: "flight", icon: "✈️", label: "Flight" },
  { mode: "train", icon: "🚆", label: "Train" },
  { mode: "bus", icon: "🚌", label: "Bus" },
  { mode: "car", icon: "🚗", label: "Own car" },
  { mode: "cab", icon: "🚕", label: "Cab / taxi" },
  { mode: "metro", icon: "🚇", label: "Metro" },
  { mode: "ferry", icon: "⛴️", label: "Ferry" },
  { mode: "bike", icon: "🛵", label: "Bike / scooter" },
  { mode: "walk", icon: "🚶", label: "Walk" },
];

export const KIND_META: Record<ItemKind, { icon: string; label: string }> = {
  transport: { icon: "🧭", label: "Transport" },
  activity: { icon: "📍", label: "Activity" },
  food: { icon: "🍽️", label: "Food" },
  other: { icon: "🧾", label: "Other" },
};

export interface PlanItem {
  id: string;
  kind: ItemKind;
  /** "HH:MM" */
  time: string;
  title: string;
  mode?: TransportMode;
  from?: string;
  to?: string;
  cost: number;
  link?: string;
  booked?: boolean;
}

export interface PlanStay {
  name: string;
  cost: number;
  link?: string;
  booked?: boolean;
}

export interface PlanDay {
  id: string;
  title: string;
  /** null = no stay needed that night (e.g. day trip home, overnight train). */
  stay: PlanStay | null;
  items: PlanItem[];
}

export type PlanDetail = "simple" | "detailed";

export interface TripPlan {
  v: 1;
  travellers: number;
  /** How the planner shows this trip: a quick list, or every field. Data is the same either way. */
  detail: PlanDetail;
  days: PlanDay[];
}

export function emptyPlan(): TripPlan {
  return { v: 1, travellers: 1, detail: "simple", days: [] };
}

function num(x: unknown): number {
  return typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : 0;
}
function str(x: unknown): string {
  return typeof x === "string" ? x : "";
}

/** Splits a trip note into free-form notes and the structured plan (null when there is none or it is unreadable). */
export function splitTripNote(note: string | null | undefined): { notes: string; plan: TripPlan | null } {
  const text = note ?? "";
  const at = text.indexOf(PLAN_MARKER);
  if (at < 0) return { notes: text.trim(), plan: null };
  const notes = text.slice(0, at).trim();
  try {
    const raw = JSON.parse(text.slice(at + PLAN_MARKER.length).trim()) as Partial<TripPlan>;
    const days: PlanDay[] = (Array.isArray(raw.days) ? raw.days : []).map((d, i) => {
      const day = d as Partial<PlanDay>;
      const stay = day.stay as Partial<PlanStay> | null | undefined;
      return {
        id: str(day.id) || `d${i}`,
        title: str(day.title),
        stay: stay ? { name: str(stay.name), cost: num(stay.cost), link: str(stay.link) || undefined, booked: Boolean(stay.booked) } : null,
        items: (Array.isArray(day.items) ? day.items : []).map((it, j) => {
          const item = it as Partial<PlanItem>;
          const kind: ItemKind = item.kind && item.kind in KIND_META ? item.kind : "other";
          return {
            id: str(item.id) || `i${i}-${j}`,
            kind,
            time: str(item.time),
            title: str(item.title),
            mode: TRANSPORT_MODES.some((m) => m.mode === item.mode) ? item.mode : undefined,
            from: str(item.from) || undefined,
            to: str(item.to) || undefined,
            cost: num(item.cost),
            link: str(item.link) || undefined,
            booked: Boolean(item.booked),
          };
        }),
      };
    });
    const detail: PlanDetail = raw.detail === "simple" ? "simple" : "detailed";
    return { notes, plan: { v: 1, travellers: Math.max(1, Math.round(num(raw.travellers)) || 1), detail, days } };
  } catch {
    return { notes: text.trim(), plan: null };
  }
}

export function joinTripNote(notes: string, plan: TripPlan | null): string | null {
  const parts: string[] = [];
  if (notes.trim()) parts.push(notes.trim());
  if (plan && plan.days.length) parts.push(`${PLAN_MARKER}\n${JSON.stringify(plan)}`);
  return parts.length ? parts.join("\n\n") : null;
}

/** Items within a day in time order (untimed ones last, in entry order). */
export function sortedItems(items: PlanItem[]): PlanItem[] {
  return items
    .map((it, i) => ({ it, i }))
    .sort((a, b) => (a.it.time || "99:99").localeCompare(b.it.time || "99:99") || a.i - b.i)
    .map(({ it }) => it);
}

export interface PlanBudget {
  total: number;
  byKind: Record<ItemKind | "stay", number>;
  perDay: number[];
  perPerson: number;
  booked: number;
}

export function planBudget(plan: TripPlan): PlanBudget {
  const byKind: Record<ItemKind | "stay", number> = { transport: 0, stay: 0, activity: 0, food: 0, other: 0 };
  let booked = 0;
  const perDay = plan.days.map((d) => {
    let t = 0;
    for (const it of d.items) {
      byKind[it.kind] += it.cost;
      t += it.cost;
      if (it.booked) booked += it.cost;
    }
    if (d.stay) {
      byKind.stay += d.stay.cost;
      t += d.stay.cost;
      if (d.stay.booked) booked += d.stay.cost;
    }
    return t;
  });
  const total = perDay.reduce((s, x) => s + x, 0);
  return { total, byKind, perDay, perPerson: total / Math.max(1, plan.travellers), booked };
}

/** Calendar date of day `index` given the trip start (yyyy-mm-dd), or null. */
export function dayDate(start: string | null, index: number): string | null {
  if (!start) return null;
  const d = new Date(`${start}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + index);
  return d.toISOString().slice(0, 10);
}

/** Number of days a trip spans (inclusive), or 0 without both dates. */
export function tripDayCount(start: string | null, end: string | null): number {
  if (!start || !end || end < start) return 0;
  return Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
}
