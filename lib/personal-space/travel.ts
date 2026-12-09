/**
 * Pure helpers for the Travel tab of Personal Space: which bucket a trip
 * belongs in, nights/countdowns, the itinerary parsed from a trip's note,
 * and headline stats. No I/O.
 */

import type { LifeEntryRow } from "../db/schema-types";

export type TripPhase = "upcoming" | "ongoing" | "past" | "bucket";

function dayDiff(fromIso: string, toIso: string): number {
  const a = Date.UTC(+fromIso.slice(0, 4), +fromIso.slice(5, 7) - 1, +fromIso.slice(8, 10));
  const b = Date.UTC(+toIso.slice(0, 4), +toIso.slice(5, 7) - 1, +toIso.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

/**
 * - past: marked visited, or its end (or start) date is before today
 * - ongoing: today falls inside start..end
 * - upcoming: has a start date today or later
 * - bucket: no dates and not visited - a "someday" destination
 */
export function tripPhase(entry: Pick<LifeEntryRow, "done" | "start_date" | "end_date">, todayIso: string): TripPhase {
  const { start_date: start, end_date: end } = entry;
  if (entry.done) return "past";
  const last = end ?? start;
  if (last && last < todayIso) return "past";
  if (start && start <= todayIso && (!end || end >= todayIso)) return "ongoing";
  if (start && start > todayIso) return "upcoming";
  if (!start && end && end >= todayIso) return "upcoming";
  return "bucket";
}

/** Nights between start and end (inclusive dates, so 1-3 Jan = 2 nights). Null without both dates. */
export function tripNights(start: string | null, end: string | null): number | null {
  if (!start || !end) return null;
  const n = dayDiff(start, end);
  return n >= 0 ? n : null;
}

export function daysUntil(start: string | null, todayIso: string): number | null {
  if (!start) return null;
  return dayDiff(todayIso, start);
}

export interface ItineraryDay {
  label: string;
  items: string[];
}
export interface Itinerary {
  intro: string[];
  days: ItineraryDay[];
}

/**
 * Reads a day-by-day plan out of a trip's free-text note: any line that
 * starts with "Day N" (e.g. "Day 1: Arrive Kyoto", "Day 2 - Arashiyama")
 * opens a new day; lines after it (bullets or plain) are that day's
 * stops. Lines before the first "Day" heading are the trip's intro.
 */
export function parseItinerary(note: string | null | undefined): Itinerary {
  const intro: string[] = [];
  const days: ItineraryDay[] = [];
  if (!note) return { intro, days };
  for (const raw of note.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const heading = /^day\s*(\d+)\s*[:\-–.]?\s*(.*)$/i.exec(line);
    if (heading) {
      const title = heading[2].trim();
      days.push({ label: `Day ${heading[1]}${title ? ` · ${title}` : ""}`, items: [] });
      continue;
    }
    const item = line.replace(/^[-*•]\s*/, "");
    if (days.length) days[days.length - 1].items.push(item);
    else intro.push(item);
  }
  return { intro, days };
}

export interface TravelStats {
  trips: number;
  places: number;
  nights: number;
  spent: number;
  upcoming: number;
  bucket: number;
}

export function travelStats(entries: LifeEntryRow[], todayIso: string): TravelStats {
  const places = new Set<string>();
  let nights = 0;
  let spent = 0;
  let trips = 0;
  let upcoming = 0;
  let bucket = 0;
  for (const e of entries) {
    const phase = tripPhase(e, todayIso);
    if (phase === "bucket") bucket++;
    if (phase === "upcoming") upcoming++;
    if (phase === "past" || phase === "ongoing") {
      trips++;
      if (e.location) places.add(e.location.trim().toLowerCase());
      nights += tripNights(e.start_date, e.end_date) ?? 0;
      spent += e.cost ?? 0;
    }
  }
  return { trips, places: places.size, nights, spent, upcoming, bucket };
}

/** A stable gradient for a destination without a photo, picked from its name. */
const DESTINATION_GRADIENTS = [
  "linear-gradient(135deg, #0f4c75 0%, #3282b8 55%, #bbe1fa 100%)",
  "linear-gradient(135deg, #2d6a4f 0%, #52b788 60%, #d8f3dc 100%)",
  "linear-gradient(135deg, #7b2d26 0%, #e07a5f 55%, #f2cc8f 100%)",
  "linear-gradient(135deg, #3c096c 0%, #7b2cbf 55%, #e0aaff 100%)",
  "linear-gradient(135deg, #0b525b 0%, #14919b 55%, #a8dadc 100%)",
  "linear-gradient(135deg, #6a4c93 0%, #f28482 60%, #f6bd60 100%)",
];

export function destinationGradient(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return DESTINATION_GRADIENTS[h % DESTINATION_GRADIENTS.length];
}
