/**
 * Pure helpers for the welcome quote, the Dashboard's live quote and the
 * Word of the day (direct ask). Everything is picked by the India date
 * (IST, like the rest of the app), so both words and the hour's quote stay
 * the same on every device and every reload until they are meant to change.
 */

import { WORDS, type DailyWord } from "./word-list";

const IST_OFFSET_MIN = 330;
/** The live quote moves on every this-many hours through the day. */
export const QUOTE_SLOT_HOURS = 1;
/** page_ref prefix on personal_notes rows that hold a Word-of-the-day sentence. */
export const WORD_NOTE_PREFIX = "word-of-day:";
/**
 * Short-lived cookie the sign-in API sets next to the session cookie. The
 * (app) layout reads it on the server, so the welcome popup is in the very
 * first HTML and covers the page from the first frame (it used to wait for
 * a sessionStorage check after hydration, so the sidebar showed first).
 * WelcomeQuote clears it as soon as it mounts: once per sign-in.
 */
export const WELCOME_COOKIE = "mj-welcome";
export const WELCOME_COOKIE_MAX_AGE = 120;

const WELCOME_DATE_FMT = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Asia/Kolkata",
});

export interface WelcomeOpenState {
  index: number;
  greeting: string;
  dateLabel: string;
}

/** What the welcome popup opens with: a random quote, the IST greeting and date. */
export function welcomeOpenState(quoteCount: number, nowMs: number, random: number = Math.random()): WelcomeOpenState | null {
  if (quoteCount <= 0) return null;
  return {
    index: Math.min(quoteCount - 1, Math.floor(random * quoteCount)),
    greeting: greetingFor(istClock(nowMs).hour),
    dateLabel: WELCOME_DATE_FMT.format(nowMs),
  };
}

/** welcomeOpenState for right now (the layout calls this rather than Date.now() directly). */
export function welcomeOpenStateNow(quoteCount: number): WelcomeOpenState | null {
  return welcomeOpenState(quoteCount, Date.now());
}

export interface IstClock {
  /** YYYY-MM-DD in IST. */
  dateKey: string;
  /** 0-23 in IST. */
  hour: number;
  /** Minutes since IST midnight, 0-1439. */
  minuteOfDay: number;
}

export function istClock(nowMs: number): IstClock {
  const d = new Date(nowMs + IST_OFFSET_MIN * 60_000);
  const hour = d.getUTCHours();
  return { dateKey: d.toISOString().slice(0, 10), hour, minuteOfDay: hour * 60 + d.getUTCMinutes() };
}

/** The IST clock right now (server components call this rather than Date.now() directly). */
export function istClockNow(): IstClock {
  return istClock(Date.now());
}

/** Whole days since 1970-01-01 for a YYYY-MM-DD key. */
export function dayNumber(dateKey: string): number {
  return Math.floor(Date.parse(`${dateKey}T00:00:00Z`) / 86_400_000);
}

export function greetingFor(hour: number): string {
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  if (hour >= 17 && hour < 22) return "Good evening";
  return "Burning the midnight oil";
}

/**
 * A fixed shuffle of 0..n-1 (same every time for the same n), so the word
 * order isn't just alphabetical-ish list order. Small LCG, deterministic.
 */
function fixedOrder(n: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  let seed = 20261209;
  for (let i = n - 1; i > 0; i--) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    const j = seed % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/**
 * Today's two words. Day N takes positions 2N and 2N+1 of a fixed shuffle,
 * so no word repeats until the whole list has been used.
 */
export function wordsForDate(dateKey: string, list: DailyWord[] = WORDS): [DailyWord, DailyWord] {
  const n = list.length;
  const order = fixedOrder(n);
  const day = dayNumber(dateKey);
  const a = order[(((2 * day) % n) + n) % n];
  const b = order[(((2 * day + 1) % n) + n) % n];
  return [list[a], list[b === a ? (a + 1) % n : b]];
}

export function findWord(word: string, list: DailyWord[] = WORDS): DailyWord | undefined {
  const w = word.toLowerCase();
  return list.find((x) => x.word === w);
}

/** Index of the quote for a date + hour. Moves one step per slot; each day starts somewhere new. */
export function quoteIndexFor(count: number, dateKey: string, hour: number): number {
  if (count <= 0) return 0;
  const slot = Math.floor(hour / QUOTE_SLOT_HOURS);
  const slotsPerDay = Math.ceil(24 / QUOTE_SLOT_HOURS);
  const start = dayNumber(dateKey) * slotsPerDay;
  return (((start + slot) % count) + count) % count;
}

/** Minutes until the live quote next changes. */
export function minutesToNextQuote(minuteOfDay: number): number {
  const slotMin = QUOTE_SLOT_HOURS * 60;
  return slotMin - (minuteOfDay % slotMin);
}

/** Does the sentence actually use the word (or an obvious form of it: -s, -ed, -ing, -ly...)? */
export function sentenceUsesWord(sentence: string, word: string): boolean {
  const w = word.toLowerCase();
  const stem = w.length > 4 ? w.replace(/(e|y)$/, "") : w;
  const tokens = sentence.toLowerCase().match(/[a-z]+/g) ?? [];
  return tokens.some((t) => t === w || t.startsWith(stem));
}

export function wordNoteRef(dateKey: string, word: string): string {
  return `${WORD_NOTE_PREFIX}${dateKey}:${word.toLowerCase()}`;
}

export function parseWordNoteRef(ref: string | null): { dateKey: string; word: string } | null {
  if (!ref || !ref.startsWith(WORD_NOTE_PREFIX)) return null;
  const m = /^(\d{4}-\d{2}-\d{2}):([a-z-]+)$/.exec(ref.slice(WORD_NOTE_PREFIX.length));
  return m ? { dateKey: m[1], word: m[2] } : null;
}

export function isWordNote(ref: string | null): boolean {
  return !!ref && ref.startsWith(WORD_NOTE_PREFIX);
}

function shiftDate(dateKey: string, days: number): string {
  return new Date(Date.parse(`${dateKey}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Days in a row with at least one sentence written, counting back from
 * today - or from yesterday when today has nothing yet, so the streak
 * doesn't look broken first thing in the morning.
 */
export function practiceStreak(practisedDates: Iterable<string>, todayKey: string): number {
  const days = new Set(practisedDates);
  let cursor = days.has(todayKey) ? todayKey : shiftDate(todayKey, -1);
  let streak = 0;
  while (days.has(cursor)) {
    streak++;
    cursor = shiftDate(cursor, -1);
  }
  return streak;
}
