/**
 * Reminders: SIPs, insurance premiums, EMIs and own dates, all turned into
 * "next due" dates. Dates are plain yyyy-mm-dd strings (IST calendar days),
 * so there is no time-zone drift.
 */
export type ReminderFrequency = "monthly" | "quarterly" | "half_yearly" | "yearly" | "one_time";
export type ReminderKind = "sip" | "insurance" | "emi" | "tax" | "other";

export interface ReminderLike {
  frequency: ReminderFrequency;
  /** Day of the month for monthly rules (1-31; 31 means "last day" in short months). */
  day_of_month: number | null;
  /** Anchor date: the next/first due date for yearly, quarterly, half-yearly and one-time rules. */
  due_date: string | null;
}

const STEP: Record<Exclude<ReminderFrequency, "one_time">, number> = { monthly: 1, quarterly: 3, half_yearly: 6, yearly: 12 };

function pad(n: number): string {
  return String(n).padStart(2, "0");
}
function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
function iso(y: number, m: number, d: number): string {
  return `${y}-${pad(m)}-${pad(Math.min(d, daysInMonth(y, m)))}`;
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000);
}

/** The first due date on or after `today`, or null (one-time date already passed, or nothing set). */
export function nextDue(r: ReminderLike, today: string): string | null {
  const [ty, tm] = today.split("-").map(Number);
  if (r.frequency === "monthly" && r.day_of_month) {
    const thisMonth = iso(ty, tm, r.day_of_month);
    if (thisMonth >= today) return thisMonth;
    return tm === 12 ? iso(ty + 1, 1, r.day_of_month) : iso(ty, tm + 1, r.day_of_month);
  }
  if (!r.due_date) return null;
  if (r.frequency === "one_time") return r.due_date >= today ? r.due_date : null;
  const step = STEP[r.frequency as keyof typeof STEP] ?? 1;
  const [ay, am, ad] = r.due_date.split("-").map(Number);
  if (r.due_date >= today) return r.due_date;
  // Walk forward from the anchor in whole steps (at most a few hundred, so a loop is fine).
  let y = ay;
  let m = am;
  for (let n = 0; n < 1200; n++) {
    m += step;
    while (m > 12) {
      m -= 12;
      y += 1;
    }
    const d = iso(y, m, ad);
    if (d >= today) return d;
  }
  return null;
}

export type Urgency = "overdue" | "today" | "soon" | "later";

export function urgency(daysAway: number, remindDaysBefore: number): Urgency {
  if (daysAway < 0) return "overdue";
  if (daysAway === 0) return "today";
  return daysAway <= remindDaysBefore ? "soon" : "later";
}
