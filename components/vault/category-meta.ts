/**
 * Per-category display/field config for the Family Vault UI - the
 * client-side mirror of schema-types.ts's VaultItemRow doc comment and
 * app/api/vault/items/shared.ts's VALID_SUB_KINDS, kept in one place so
 * the add/edit form and the list row agree on what each column means for
 * a given category.
 */

import type { VaultItemCategory, VaultItemRow } from "@/lib/db/schema-types";

export interface VaultCategoryMeta {
  label: string;
  subKindOptions: Array<{ value: string; label: string }>;
  identifierLabel: string;
  amountPrimaryLabel: string;
  /** null = this category never uses amount_secondary (hide the field). */
  amountSecondaryLabel: string | null;
  dueDateLabel: string;
  showFrequency: boolean;
}

export const VAULT_CATEGORY_META: Record<VaultItemCategory, VaultCategoryMeta> = {
  insurance: {
    label: "Insurance",
    subKindOptions: [
      { value: "life", label: "Life" },
      { value: "health", label: "Health" },
      { value: "vehicle", label: "Vehicle" },
      { value: "home", label: "Home" },
      { value: "other", label: "Other" },
    ],
    identifierLabel: "Policy number",
    amountPrimaryLabel: "Sum assured",
    amountSecondaryLabel: "Premium",
    dueDateLabel: "Next premium due",
    showFrequency: true,
  },
  bank_account: {
    label: "Bank & FDs",
    subKindOptions: [
      { value: "savings", label: "Savings" },
      { value: "current", label: "Current" },
      { value: "fixed_deposit", label: "Fixed Deposit" },
      { value: "recurring_deposit", label: "Recurring Deposit" },
      { value: "other", label: "Other" },
    ],
    identifierLabel: "Account number",
    amountPrimaryLabel: "Principal (FD/RD)",
    amountSecondaryLabel: null,
    dueDateLabel: "Maturity date",
    showFrequency: false,
  },
  loan: {
    label: "Loans",
    subKindOptions: [
      { value: "home", label: "Home" },
      { value: "personal", label: "Personal" },
      { value: "vehicle", label: "Vehicle" },
      { value: "credit_card", label: "Credit Card" },
      { value: "other", label: "Other" },
    ],
    identifierLabel: "Loan/account number",
    amountPrimaryLabel: "Outstanding balance",
    amountSecondaryLabel: "EMI",
    dueDateLabel: "Next EMI due",
    showFrequency: true,
  },
};

export const FREQUENCY_OPTIONS: Array<{ value: NonNullable<VaultItemRow["frequency"]>; label: string }> = [
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "half_yearly", label: "Half-yearly" },
  { value: "yearly", label: "Yearly" },
  { value: "one_time", label: "One-time" },
];

export function subKindLabel(category: VaultItemCategory, subKind: string | null): string | null {
  if (!subKind) return null;
  return VAULT_CATEGORY_META[category].subKindOptions.find((o) => o.value === subKind)?.label ?? subKind;
}

export function frequencyLabel(frequency: VaultItemRow["frequency"]): string | null {
  if (!frequency) return null;
  return FREQUENCY_OPTIONS.find((o) => o.value === frequency)?.label ?? frequency;
}

export function formatDueDate(value: string): string {
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}
