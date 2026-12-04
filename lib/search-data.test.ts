import { beforeEach, describe, expect, it } from "vitest";
import { searchEverything } from "./search-data";
import { createBook } from "./db/books";
import { createLifeEntry } from "./db/life-entries";
import { createPersonalNote } from "./db/personal-notes";
import { createTradeExecution } from "./db/trade-executions";
import { __resetStoreForTests } from "./db/local-store";

const USER_ID = "praveen2013p@gmail.com";

beforeEach(async () => {
  await __resetStoreForTests();
});

function bookInput(overrides: Partial<Parameters<typeof createBook>[1]> = {}) {
  return { title: "Book", author: null, status: null, genre: null, total_pages: null, ...overrides };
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

function executionInput(overrides: Partial<Parameters<typeof createTradeExecution>[1]> = {}) {
  return {
    market: "IN" as const,
    date: "2026-01-01",
    symbol: "RELIANCE",
    side: "buy" as const,
    qty: 10,
    price: 2500,
    fees: 0,
    strategy_tag_id: null,
    stop_loss: null,
    alert_id: null,
    notes: null,
    ...overrides,
  };
}

describe("searchEverything", () => {
  it("returns nothing for a query shorter than 2 characters", async () => {
    await createBook(USER_ID, bookInput({ title: "Trading Book" }));
    expect(await searchEverything(USER_ID, "t")).toEqual([]);
  });

  it("finds a book by title", async () => {
    await createBook(USER_ID, bookInput({ title: "Trade Like a Stock Market Wizard", author: "Mark Minervini" }));
    const results = await searchEverything(USER_ID, "wizard");
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ type: "book", href: "/personal-space?tab=books" });
  });

  it("finds a book by author", async () => {
    await createBook(USER_ID, bookInput({ title: "Trade Like a Stock Market Wizard", author: "Mark Minervini" }));
    const results = await searchEverything(USER_ID, "minervini");
    expect(results).toHaveLength(1);
  });

  it("finds a life entry and links to its category tab", async () => {
    await createLifeEntry(USER_ID, entryInput({ category: "travel", title: "Kyoto trip" }));
    const results = await searchEverything(USER_ID, "kyoto");
    expect(results).toEqual([
      expect.objectContaining({ type: "life_entry", title: "Kyoto trip", href: "/personal-space?tab=travel" }),
    ]);
  });

  it("finds a personal note by insight text", async () => {
    await createPersonalNote(USER_ID, {
      book_id: null,
      insight: "Cut losses at 7-8%",
      page_ref: null,
      strategy_tag_name: null,
    });
    const results = await searchEverything(USER_ID, "cut losses");
    expect(results).toHaveLength(1);
    expect(results[0].type).toBe("note");
  });

  it("finds a trade execution by symbol and links to the right market page", async () => {
    await createTradeExecution(USER_ID, executionInput());
    const results = await searchEverything(USER_ID, "reliance");
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ type: "trade", href: "/in-market-business" });
  });

  it("links a US trade to the US market page", async () => {
    await createTradeExecution(USER_ID, executionInput({ market: "US", symbol: "AAPL" }));
    const results = await searchEverything(USER_ID, "aapl");
    expect(results[0]).toMatchObject({ href: "/us-market-business" });
  });

  it("never mixes up results between users", async () => {
    await createBook("other@example.com", bookInput({ title: "Someone else's book" }));
    const results = await searchEverything(USER_ID, "someone");
    expect(results).toEqual([]);
  });
});
