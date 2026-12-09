import { describe, expect, it } from "vitest";
import type { VaultItemRow } from "../db/schema-types";
import { buildVaultOverview } from "./overview";

function item(p: Partial<VaultItemRow>): VaultItemRow {
  return {
    id: Math.random().toString(),
    category: "insurance",
    owner_label: "Family",
    title: "x",
    institution: "y",
    sub_kind: null,
    identifier_enc: null,
    amount_primary: null,
    amount_secondary: null,
    frequency: null,
    due_date: null,
    nominee: null,
    notes: null,
    created_by_user_id: null,
    created_at: "",
    updated_at: "",
    ...p,
  };
}

describe("buildVaultOverview", () => {
  it("sums covers, deposits, loans and annualised outgo", () => {
    const o = buildVaultOverview(
      [
        item({ sub_kind: "life", amount_primary: 1e7, amount_secondary: 20000, frequency: "yearly", nominee: "A" }),
        item({ sub_kind: "health", amount_primary: 1e6, amount_secondary: 5000, frequency: "half_yearly" }),
        item({ category: "bank_account", amount_primary: 5e5, nominee: "B", due_date: "2026-12-20" }),
        item({ category: "loan", amount_primary: 3e6, amount_secondary: 30000, frequency: "monthly", due_date: "2026-12-05" }),
      ],
      "2026-12-09",
    );
    expect(o.lifeCover).toBe(1e7);
    expect(o.healthCover).toBe(1e6);
    expect(o.deposits).toBe(5e5);
    expect(o.loansOutstanding).toBe(3e6);
    expect(o.yearlyOutgo).toBe(20000 + 10000 + 360000);
    expect(o.nomineePct).toBeCloseTo(66.67, 1);
    expect(o.missingNominee).toHaveLength(1);
    expect(o.upcoming.map((u) => u.days)).toEqual([11]);
  });

  it("is empty-safe", () => {
    const o = buildVaultOverview([], "2026-12-09");
    expect(o.nomineePct).toBeNull();
    expect(o.upcoming).toEqual([]);
  });
});
