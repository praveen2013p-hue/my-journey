/**
 * Shared field parsing for the vault_items routes. sub_kind's valid set
 * and which fields are meaningful depend on `category` (see
 * schema-types.ts's VaultItemRow doc comment) - validated here once,
 * shared by POST and PATCH the same way app/api/life-entries/shared.ts
 * does for life_entries.
 */

import type { VaultItemCategory, VaultItemRow } from "@/lib/db/schema-types";

const VALID_CATEGORIES: VaultItemCategory[] = ["insurance", "bank_account", "loan"];

const VALID_SUB_KINDS: Record<VaultItemCategory, string[]> = {
  insurance: ["life", "health", "vehicle", "home", "other"],
  bank_account: ["savings", "current", "fixed_deposit", "recurring_deposit", "other"],
  loan: ["home", "personal", "vehicle", "credit_card", "other"],
};

const VALID_FREQUENCIES: NonNullable<VaultItemRow["frequency"]>[] = [
  "monthly",
  "quarterly",
  "half_yearly",
  "yearly",
  "one_time",
];

export function parseCategory(value: unknown): VaultItemCategory | null {
  return typeof value === "string" && (VALID_CATEGORIES as string[]).includes(value)
    ? (value as VaultItemCategory)
    : null;
}

function isDateString(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function parseString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function parseNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

export interface VaultItemFields {
  owner_label: string;
  sub_kind: string | null;
  identifier: string | null;
  amount_primary: number | null;
  amount_secondary: number | null;
  frequency: VaultItemRow["frequency"];
  due_date: string | null;
  nominee: string | null;
  notes: string | null;
}

/** `category` must already be validated (parseCategory) - sub_kind's valid set depends on it. */
export function parseVaultItemFields(
  body: Record<string, unknown> | null,
  category: VaultItemCategory,
): VaultItemFields | "invalid" {
  if (body?.sub_kind !== undefined && body.sub_kind !== null && !VALID_SUB_KINDS[category].includes(body.sub_kind as string)) {
    return "invalid";
  }
  if (body?.frequency !== undefined && body.frequency !== null && !VALID_FREQUENCIES.includes(body.frequency as never)) {
    return "invalid";
  }
  if (body?.due_date !== undefined && body.due_date !== null && !isDateString(body.due_date)) return "invalid";

  return {
    owner_label: parseString(body?.owner_label) ?? "Self",
    sub_kind: (body?.sub_kind as string) ?? null,
    identifier: parseString(body?.identifier),
    amount_primary: parseNumber(body?.amount_primary),
    amount_secondary: parseNumber(body?.amount_secondary),
    frequency: (body?.frequency as VaultItemFields["frequency"]) ?? null,
    due_date: isDateString(body?.due_date) ? body.due_date : null,
    nominee: parseString(body?.nominee),
    notes: parseString(body?.notes),
  };
}

/** For PATCH - only fields actually present in the body are included, so an omitted field is left unchanged rather than reset to null/default. */
export function parsePartialVaultItemFields(
  body: Record<string, unknown> | null,
  category: VaultItemCategory,
): Partial<VaultItemFields> | "invalid" {
  const full = parseVaultItemFields(body, category);
  if (full === "invalid") return "invalid";

  const partial: Partial<VaultItemFields> = {};
  for (const key of Object.keys(full) as Array<keyof VaultItemFields>) {
    if (body?.[key] !== undefined) {
      (partial as Record<string, unknown>)[key] = full[key];
    }
  }
  return partial;
}
