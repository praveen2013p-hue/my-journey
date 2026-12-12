import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPendingDeletes, subscribeToasts, undoableDelete, type ToastItem } from "./toast";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function latest(): ToastItem[] {
  let seen: ToastItem[] = [];
  const off = subscribeToasts((items) => (seen = items));
  off();
  return seen;
}

describe("undoableDelete", () => {
  it("goes ahead once the undo window passes", async () => {
    const p = undoableDelete("Deleting A", 5000);
    vi.advanceTimersByTime(5000);
    await expect(p).resolves.toBe(true);
  });

  it("stops when Undo is pressed", async () => {
    const p = undoableDelete("Deleting B", 5000);
    latest().find((t) => t.message === "Deleting B")?.undo?.();
    await expect(p).resolves.toBe(false);
  });

  it("ignores a second press of the same delete while waiting", async () => {
    const first = undoableDelete("Deleting C", 5000);
    await expect(undoableDelete("Deleting C", 5000)).resolves.toBe(false);
    vi.advanceTimersByTime(5000);
    await expect(first).resolves.toBe(true);
  });

  it("runs waiting deletes at once when the page closes", async () => {
    const p = undoableDelete("Deleting D", 5000);
    flushPendingDeletes();
    await expect(p).resolves.toBe(true);
  });
});
