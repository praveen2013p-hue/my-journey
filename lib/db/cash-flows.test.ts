import { beforeEach, describe, expect, it } from "vitest";
import { createCashFlow, deleteCashFlow, listCashFlows, updateCashFlow } from "./cash-flows";
import { __resetStoreForTests } from "./local-store";

beforeEach(async () => {
  await __resetStoreForTests();
});

describe("cash flows", () => {
  it("creates and lists a user's cash flows, oldest first", async () => {
    await createCashFlow("u1", {
      date: "2026-03-01",
      type: "deposit",
      amount: 5000,
      inr_amount: null,
      fx_rate: null,
      note: null,
    });
    await createCashFlow("u1", {
      date: "2026-01-01",
      type: "deposit",
      amount: 10000,
      inr_amount: null,
      fx_rate: null,
      note: "first",
    });
    const rows = await listCashFlows("u1");
    expect(rows.map((r) => r.date)).toEqual(["2026-01-01", "2026-03-01"]);
    expect(rows[0].note).toBe("first");
  });

  it("keeps cash flows separate per user", async () => {
    await createCashFlow("u1", {
      date: "2026-01-01",
      type: "deposit",
      amount: 1000,
      inr_amount: null,
      fx_rate: null,
      note: null,
    });
    await createCashFlow("u2", {
      date: "2026-01-01",
      type: "deposit",
      amount: 1000,
      inr_amount: null,
      fx_rate: null,
      note: null,
    });
    expect(await listCashFlows("u1")).toHaveLength(1);
    expect(await listCashFlows("u2")).toHaveLength(1);
  });

  it("deletes a cash flow, only for the owning user", async () => {
    const row = await createCashFlow("u1", {
      date: "2026-01-01",
      type: "withdrawal",
      amount: 500,
      inr_amount: null,
      fx_rate: null,
      note: null,
    });
    await deleteCashFlow("u2", row.id);
    expect(await listCashFlows("u1")).toHaveLength(1);
    await deleteCashFlow("u1", row.id);
    expect(await listCashFlows("u1")).toHaveLength(0);
  });

  it("records the INR amount and FX rate a deposit converted at", async () => {
    const row = await createCashFlow("u1", {
      date: "2026-01-01",
      type: "deposit",
      amount: 1000,
      inr_amount: 83500,
      fx_rate: 83.5,
      note: null,
    });
    expect(row.inr_amount).toBe(83500);
    expect(row.fx_rate).toBe(83.5);
    const [listed] = await listCashFlows("u1");
    expect(listed.inr_amount).toBe(83500);
    expect(listed.fx_rate).toBe(83.5);
  });

  it("updates a cash flow's editable fields", async () => {
    const row = await createCashFlow("u1", {
      date: "2026-01-01",
      type: "deposit",
      amount: 1000,
      inr_amount: null,
      fx_rate: null,
      note: null,
    });
    const updated = await updateCashFlow("u1", row.id, { amount: 1200, note: "corrected" });
    expect(updated?.amount).toBe(1200);
    expect(updated?.note).toBe("corrected");
    const [listed] = await listCashFlows("u1");
    expect(listed.amount).toBe(1200);
  });

  it("never updates another user's cash flow", async () => {
    const row = await createCashFlow("u1", {
      date: "2026-01-01",
      type: "deposit",
      amount: 1000,
      inr_amount: null,
      fx_rate: null,
      note: null,
    });
    const result = await updateCashFlow("u2", row.id, { amount: 9999 });
    expect(result).toBeNull();
    const [unchanged] = await listCashFlows("u1");
    expect(unchanged.amount).toBe(1000);
  });
});
