import { beforeEach, describe, expect, it } from "vitest";
import { createVaultItem } from "../db/vault-items";
import { __resetStoreForTests } from "../db/local-store";
import { getUpcomingVaultReminders } from "./reminders";

const NOW = new Date("2026-06-15T10:00:00Z");

beforeEach(async () => {
  // nominee/notes are encrypted on save, so a key must exist (it always does in production).
  process.env.VAULT_ENC_KEY ??= "test-vault-encryption-key-at-least-32-chars";
  await __resetStoreForTests();
});

describe("getUpcomingVaultReminders", () => {
  it("includes a due date within the window, across every category", async () => {
    await createVaultItem("user-1", {
      category: "insurance",
      owner_label: "Self",
      title: "LIC Jeevan Anand",
      institution: "LIC",
      sub_kind: "life",
      amount_primary: 500000,
      amount_secondary: 12000,
      frequency: "yearly",
      due_date: "2026-06-20",
      nominee: "Spouse",
      notes: null,
    });
    await createVaultItem("user-1", {
      category: "loan",
      owner_label: "Self",
      title: "Home loan",
      institution: "HDFC",
      sub_kind: "home",
      amount_primary: 2000000,
      amount_secondary: 25000,
      frequency: "monthly",
      due_date: "2026-06-25",
      nominee: null,
      notes: null,
    });

    const reminders = await getUpcomingVaultReminders(30, NOW);
    expect(reminders.map((r) => r.title)).toEqual(["LIC Jeevan Anand", "Home loan"]);
    expect(reminders[0].daysUntilDue).toBe(5);
    expect(reminders[1].daysUntilDue).toBe(10);
  });

  it("excludes a due date in the past and one beyond the window", async () => {
    await createVaultItem("user-1", {
      category: "bank_account",
      owner_label: "Self",
      title: "Old FD",
      institution: "SBI",
      sub_kind: "fixed_deposit",
      amount_primary: 100000,
      amount_secondary: null,
      frequency: null,
      due_date: "2026-05-01",
      nominee: null,
      notes: null,
    });
    await createVaultItem("user-1", {
      category: "bank_account",
      owner_label: "Self",
      title: "Far-off FD",
      institution: "SBI",
      sub_kind: "fixed_deposit",
      amount_primary: 100000,
      amount_secondary: null,
      frequency: null,
      due_date: "2026-12-01",
      nominee: null,
      notes: null,
    });

    const reminders = await getUpcomingVaultReminders(30, NOW);
    expect(reminders).toEqual([]);
  });

  it("ignores items with no due date", async () => {
    await createVaultItem("user-1", {
      category: "bank_account",
      owner_label: "Self",
      title: "Savings account",
      institution: "SBI",
      sub_kind: "savings",
      amount_primary: null,
      amount_secondary: null,
      frequency: null,
      due_date: null,
      nominee: null,
      notes: null,
    });

    const reminders = await getUpcomingVaultReminders(30, NOW);
    expect(reminders).toEqual([]);
  });
});
