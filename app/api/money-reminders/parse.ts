import type { MoneyReminderInput } from "@/lib/db/money-tools";

const KINDS = ["sip", "insurance", "emi", "tax", "other"];
const FREQS = ["monthly", "quarterly", "half_yearly", "yearly", "one_time"];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Turns a request body into a reminder, or null when it is not valid. */
export function parseReminder(body: unknown): MoneyReminderInput | null {
  const b = body as Record<string, unknown> | null;
  if (!b || typeof b !== "object") return null;
  const title = typeof b.title === "string" ? b.title.trim().slice(0, 100) : "";
  const kind = typeof b.kind === "string" && KINDS.includes(b.kind) ? (b.kind as MoneyReminderInput["kind"]) : "other";
  const frequency = typeof b.frequency === "string" && FREQS.includes(b.frequency) ? (b.frequency as MoneyReminderInput["frequency"]) : null;
  const amount = b.amount == null || b.amount === "" ? null : Number(b.amount);
  const day = b.day_of_month == null || b.day_of_month === "" ? null : Number(b.day_of_month);
  const date = typeof b.due_date === "string" && DATE_RE.test(b.due_date) ? b.due_date : null;
  const before = b.remind_days_before == null ? 3 : Number(b.remind_days_before);
  if (!title || !frequency) return null;
  if (amount !== null && !(amount >= 0)) return null;
  if (!(before >= 0 && before <= 60)) return null;
  if (frequency === "monthly") {
    if (!day || !Number.isInteger(day) || day < 1 || day > 31) return null;
  } else if (!date) {
    return null;
  }
  return {
    kind, title, amount, frequency, day_of_month: frequency === "monthly" ? day : null,
    due_date: frequency === "monthly" ? null : date, remind_days_before: Math.round(before), active: true,
  };
}
