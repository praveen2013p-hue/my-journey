/**
 * Dashboard "coming up" widget for Family Vault (direct ask: a premium-due
 * reminder, not just for family in an emergency but useful day to day).
 * Scans every category's shared `due_date` column (next premium / next
 * EMI / FD-RD maturity - see schema-types.ts's VaultItemRow doc comment),
 * not insurance alone, since it's the same field doing the same job for
 * all three.
 */

import { differenceInCalendarDays, formatISO } from "date-fns";
import { listVaultItems } from "../db/vault-items";
import type { VaultItemRow } from "../db/schema-types";

export interface VaultReminder {
  id: string;
  title: string;
  institution: string;
  category: VaultItemRow["category"];
  dueDate: string;
  daysUntilDue: number;
  amountSecondary: number | null;
}

const DEFAULT_WINDOW_DAYS = 30;

export async function getUpcomingVaultReminders(
  withinDays = DEFAULT_WINDOW_DAYS,
  now = new Date(),
): Promise<VaultReminder[]> {
  const items = await listVaultItems();
  const today = now;
  const todayIso = formatISO(today, { representation: "date" });

  return items
    .filter((i): i is VaultItemRow & { due_date: string } => i.due_date !== null && i.due_date >= todayIso)
    .map((i) => ({
      id: i.id,
      title: i.title,
      institution: i.institution,
      category: i.category,
      dueDate: i.due_date,
      daysUntilDue: differenceInCalendarDays(new Date(`${i.due_date}T00:00:00`), today),
      amountSecondary: i.amount_secondary,
    }))
    .filter((r) => r.daysUntilDue <= withinDays)
    .sort((a, b) => a.daysUntilDue - b.daysUntilDue);
}
