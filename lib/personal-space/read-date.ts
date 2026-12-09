/*
 * "When did I read this book?" - flexible precision for back entries.
 * Stored in books.finished_at (timestamptz), always at 12:00 UTC so the
 * calendar day is the same in India and the US. The precision rides in
 * the seconds/milliseconds, so no migration is needed:
 *   12:00:01.001 -> only the year is known  ("Read in 2019")
 *   12:00:02.002 -> month and year          ("Read Mar 2019")
 *   anything else -> an exact day           ("Finished 12 Mar 2019"),
 * which also covers the timestamps the app set automatically before.
 */

export type ReadPrecision = "year" | "month" | "day";

export interface ReadDate {
  year: number;
  /** 1-12, null when only the year is known. */
  month: number | null;
  /** 1-31, null unless the exact day is known. */
  day: number | null;
  precision: ReadPrecision;
}

const YEAR_MARK = "12:00:01.001";
const MONTH_MARK = "12:00:02.002";
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const pad = (n: number) => String(n).padStart(2, "0");

export function encodeReadDate(
  year: number,
  month?: number | null,
  day?: number | null,
): string {
  if (!month) return `${year}-01-01T${YEAR_MARK}Z`;
  if (!day) return `${year}-${pad(month)}-01T${MONTH_MARK}Z`;
  return `${year}-${pad(month)}-${pad(day)}T12:00:00.000Z`;
}

export function decodeReadDate(
  iso: string | null | undefined,
): ReadDate | null {
  if (!iso) return null;
  const m =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}:\d{2}:\d{2}(?:\.\d+)?))?/.exec(iso);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const time = (m[4] ?? "").padEnd(12, "0").slice(0, 12);
  if (time === YEAR_MARK)
    return { year, month: null, day: null, precision: "year" };
  if (time === MONTH_MARK)
    return { year, month, day: null, precision: "month" };
  if (m[4] && !time.startsWith("12:00:00")) {
    // An automatic timestamp: use the calendar day in India, where the app is used.
    const d = new Date(iso);
    if (!Number.isNaN(d.getTime())) {
      const ist = new Date(d.getTime() + 330 * 60_000);
      return {
        year: ist.getUTCFullYear(),
        month: ist.getUTCMonth() + 1,
        day: ist.getUTCDate(),
        precision: "day",
      };
    }
  }
  return { year, month, day, precision: "day" };
}

export function readYear(iso: string | null | undefined): number | null {
  return decodeReadDate(iso)?.year ?? null;
}

/** "Read in 2019", "Read Mar 2019", "Finished 12 Mar 2019". */
export function readDateLabel(iso: string | null | undefined): string | null {
  const d = decodeReadDate(iso);
  if (!d) return null;
  if (d.precision === "year") return `Read in ${d.year}`;
  if (d.precision === "month") return `Read ${MONTHS[d.month! - 1]} ${d.year}`;
  return `Finished ${d.day} ${MONTHS[d.month! - 1]} ${d.year}`;
}

export function monthName(month: number): string {
  return MONTHS[month - 1];
}

/** Years for the picker: this year back to 1950, newest first. */
export function readYearOptions(thisYear: number): number[] {
  return Array.from({ length: thisYear - 1949 }, (_, i) => thisYear - i);
}

/** Valid ISO date/time, not in the future (a day of slack for time zones). */
export function isValidReadDate(
  value: unknown,
  now = Date.now(),
): value is string {
  if (typeof value !== "string") return false;
  const t = Date.parse(value);
  return (
    Number.isFinite(t) && t <= now + 86_400_000 && t >= Date.parse("1900-01-01")
  );
}
