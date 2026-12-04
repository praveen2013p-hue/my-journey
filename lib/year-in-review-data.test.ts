import { beforeEach, describe, expect, it } from "vitest";
import { getYearInReviewData } from "./year-in-review-data";
import { createBook, updateBook } from "./db/books";
import { createLifeEntry } from "./db/life-entries";
import { createTradeExecution } from "./db/trade-executions";
import { __resetStoreForTests } from "./db/local-store";
import { LIFE_ENTRY_CATEGORIES } from "./personal-space-data";
import type { LifeEntryCategory, LifeEntryRow } from "./db/schema-types";

const USER_ID = "praveen2013p@gmail.com";

beforeEach(async () => {
  await __resetStoreForTests();
});

function emptyByCategory(): Record<LifeEntryCategory, LifeEntryRow[]> {
  return Object.fromEntries(LIFE_ENTRY_CATEGORIES.map((c): [LifeEntryCategory, LifeEntryRow[]] => [c, []])) as Record<
    LifeEntryCategory,
    LifeEntryRow[]
  >;
}

function entryInput(overrides: Partial<Parameters<typeof createLifeEntry>[1]> = {}) {
  return {
    category: "travel" as const,
    title: "Entry",
    note: null,
    location: null,
    start_date: null,
    end_date: null,
    cost: null,
    photo_url: null,
    price: null,
    link: null,
    priority: null,
    category_tag: null,
    target_date: null,
    ...overrides,
  };
}

describe("getYearInReviewData", () => {
  it("always includes the current year, even with nothing in it", async () => {
    const data = await getYearInReviewData(USER_ID, [], emptyByCategory());
    expect(data.years[0].year).toBe(String(new Date().getFullYear()));
  });

  it("buckets a trip by its start_date year, not when it was added", async () => {
    const entry = await createLifeEntry(USER_ID, entryInput({ start_date: "2025-05-01" }));
    const byCategory = emptyByCategory();
    byCategory.travel = [entry];
    const data = await getYearInReviewData(USER_ID, [], byCategory);
    const year2025 = data.years.find((y) => y.year === "2025");
    expect(year2025?.trips.map((t) => t.id)).toEqual([entry.id]);
  });

  it("buckets a finished book by its finished_at year", async () => {
    const book = await createBook(USER_ID, {
      title: "Book",
      author: null,
      status: null,
      genre: null,
      total_pages: null,
    });
    const finished = await updateBook(USER_ID, book.id, { status: "finished" });
    const data = await getYearInReviewData(USER_ID, [finished!], emptyByCategory());
    const thisYear = String(new Date().getFullYear());
    const year = data.years.find((y) => y.year === thisYear);
    expect(year?.booksFinished.map((b) => b.id)).toEqual([book.id]);
  });

  it("counts entries added this year by category", async () => {
    const entry = await createLifeEntry(USER_ID, entryInput({ category: "dream", title: "Run a marathon" }));
    const byCategory = emptyByCategory();
    byCategory.dream = [entry];
    const data = await getYearInReviewData(USER_ID, [], byCategory);
    const thisYear = String(new Date().getFullYear());
    const year = data.years.find((y) => y.year === thisYear);
    expect(year?.entriesAddedByCategory.dream).toBe(1);
  });

  it("buckets realized trading P&L by the sell year, per market", async () => {
    await createTradeExecution(USER_ID, {
      market: "US",
      date: "2025-01-01",
      symbol: "AAPL",
      side: "buy",
      qty: 10,
      price: 100,
      fees: 0,
      strategy_tag_id: null,
      stop_loss: null,
      alert_id: null,
      notes: null,
    });
    await createTradeExecution(USER_ID, {
      market: "US",
      date: "2025-06-01",
      symbol: "AAPL",
      side: "sell",
      qty: 10,
      price: 150,
      fees: 0,
      strategy_tag_id: null,
      stop_loss: null,
      alert_id: null,
      notes: null,
    });
    const data = await getYearInReviewData(USER_ID, [], emptyByCategory());
    const year2025 = data.years.find((y) => y.year === "2025");
    expect(year2025?.realizedPnl).toEqual([{ market: "US", pnlAbs: 500, closedTrades: 1 }]);
  });

  it("counts all-time done entries regardless of year", async () => {
    const entry = await createLifeEntry(USER_ID, entryInput({ category: "wishlist", title: "Laptop" }));
    const byCategory = emptyByCategory();
    byCategory.wishlist = [{ ...entry, done: true }];
    const data = await getYearInReviewData(USER_ID, [], byCategory);
    expect(data.allTime.wishlistGot).toBe(1);
  });
});
