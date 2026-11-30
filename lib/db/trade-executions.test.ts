import { beforeEach, describe, expect, it } from "vitest";
import { __resetStoreForTests } from "./local-store";
import {
  createTradeExecution,
  deleteTradeExecution,
  listTradeExecutions,
  updateTradeExecution,
} from "./trade-executions";

beforeEach(async () => {
  await __resetStoreForTests();
});

function newExecution(overrides: Partial<Parameters<typeof createTradeExecution>[1]> = {}) {
  return {
    market: "US" as const,
    date: "2026-01-10",
    symbol: "AAPL",
    side: "buy" as const,
    qty: 10,
    price: 200,
    fees: 0,
    strategy_tag_id: null,
    stop_loss: null,
    alert_id: null,
    notes: null,
    ...overrides,
  };
}

describe("trade executions", () => {
  it("creates and lists a user's executions, oldest first", async () => {
    await createTradeExecution("u1", newExecution({ date: "2026-02-01", symbol: "MSFT" }));
    await createTradeExecution("u1", newExecution({ date: "2026-01-01", symbol: "AAPL" }));
    const rows = await listTradeExecutions("u1", "US");
    expect(rows.map((r) => r.symbol)).toEqual(["AAPL", "MSFT"]);
  });

  it("keeps executions separate per user", async () => {
    await createTradeExecution("u1", newExecution());
    await createTradeExecution("u2", newExecution());
    expect(await listTradeExecutions("u1", "US")).toHaveLength(1);
    expect(await listTradeExecutions("u2", "US")).toHaveLength(1);
  });

  it("updates an execution's editable fields", async () => {
    const row = await createTradeExecution("u1", newExecution());
    await updateTradeExecution("u1", row.id, { price: 210, qty: 5 });
    const [updated] = await listTradeExecutions("u1", "US");
    expect(updated.price).toBe(210);
    expect(updated.qty).toBe(5);
  });

  it("never updates or deletes another user's execution", async () => {
    const row = await createTradeExecution("u1", newExecution());
    await updateTradeExecution("u2", row.id, { price: 999 });
    await deleteTradeExecution("u2", row.id);
    const [unchanged] = await listTradeExecutions("u1", "US");
    expect(unchanged.price).toBe(200);
  });

  it("deletes an execution", async () => {
    const row = await createTradeExecution("u1", newExecution());
    await deleteTradeExecution("u1", row.id);
    expect(await listTradeExecutions("u1", "US")).toHaveLength(0);
  });

  it("keeps US and IN executions separate for the same user", async () => {
    await createTradeExecution("u1", newExecution({ market: "US", symbol: "AAPL" }));
    await createTradeExecution("u1", newExecution({ market: "IN", symbol: "RELIANCE" }));
    const usRows = await listTradeExecutions("u1", "US");
    const inRows = await listTradeExecutions("u1", "IN");
    expect(usRows.map((r) => r.symbol)).toEqual(["AAPL"]);
    expect(inRows.map((r) => r.symbol)).toEqual(["RELIANCE"]);
  });
});
