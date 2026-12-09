import type { VaultItemRow } from "../db/schema-types";

const PER_YEAR: Record<NonNullable<VaultItemRow["frequency"]>, number> = {
  monthly: 12,
  quarterly: 4,
  half_yearly: 2,
  yearly: 1,
  one_time: 0,
};

export interface VaultOverview {
  lifeCover: number;
  healthCover: number;
  deposits: number;
  loansOutstanding: number;
  /** Insurance premiums + loan EMIs, annualised from their frequency. */
  yearlyOutgo: number;
  /** Share of insurance + bank items that name a nominee (0-100), null when there are none. */
  nomineePct: number | null;
  missingNominee: VaultItemRow[];
  upcoming: { item: VaultItemRow; days: number }[];
}

function daysUntil(dueIso: string, todayIso: string): number {
  return Math.round((Date.parse(`${dueIso}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 86_400_000);
}

/** One-glance family readiness summary: covers, deposits, debts, yearly outgo, nominee gaps, what's due soon. */
export function buildVaultOverview(items: VaultItemRow[], todayIso: string, windowDays = 60): VaultOverview {
  let lifeCover = 0;
  let healthCover = 0;
  let deposits = 0;
  let loansOutstanding = 0;
  let yearlyOutgo = 0;
  for (const it of items) {
    const a = it.amount_primary ?? 0;
    if (it.category === "insurance") {
      if (it.sub_kind === "life") lifeCover += a;
      if (it.sub_kind === "health") healthCover += a;
    } else if (it.category === "bank_account") deposits += a;
    else if (it.category === "loan") loansOutstanding += a;
    if (it.category !== "bank_account" && it.amount_secondary && it.frequency) {
      yearlyOutgo += it.amount_secondary * PER_YEAR[it.frequency];
    }
  }
  const nomineeScope = items.filter((i) => i.category !== "loan");
  const missingNominee = nomineeScope.filter((i) => !i.nominee?.trim());
  const upcoming = items
    .filter((i) => i.due_date)
    .map((item) => ({ item, days: daysUntil(item.due_date!, todayIso) }))
    .filter((u) => u.days >= 0 && u.days <= windowDays)
    .sort((a, b) => a.days - b.days);
  return {
    lifeCover,
    healthCover,
    deposits,
    loansOutstanding,
    yearlyOutgo,
    nomineePct: nomineeScope.length ? ((nomineeScope.length - missingNominee.length) / nomineeScope.length) * 100 : null,
    missingNominee,
    upcoming,
  };
}
