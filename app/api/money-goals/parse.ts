import type { MoneyGoalInput } from "@/lib/db/money-tools";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Shared with PATCH: turns a request body into a goal, or null when it is not valid. */
export function parseGoal(body: unknown): MoneyGoalInput | null {
  const b = body as Record<string, unknown> | null;
  if (!b || typeof b !== "object") return null;
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 80) : "";
  const target = Number(b.target_amount);
  const ret = b.expected_return === undefined ? 12 : Number(b.expected_return);
  const source = typeof b.source === "string" && /^(mf_all|manual|mf:[0-9a-f-]{36})$/.test(b.source) ? b.source : "mf_all";
  const date = typeof b.target_date === "string" && DATE_RE.test(b.target_date) ? b.target_date : null;
  const manual = b.manual_amount == null || b.manual_amount === "" ? null : Number(b.manual_amount);
  const monthly = b.monthly_override == null || b.monthly_override === "" ? null : Number(b.monthly_override);
  if (!name || !(target > 0) || !(ret >= 0 && ret <= 30)) return null;
  if (manual !== null && !(manual >= 0)) return null;
  if (monthly !== null && !(monthly >= 0)) return null;
  const emoji = typeof b.emoji === "string" && b.emoji.trim() ? b.emoji.trim().slice(0, 4) : null;
  return { name, emoji, target_amount: target, target_date: date, expected_return: ret, source, manual_amount: manual, monthly_override: monthly };
}

