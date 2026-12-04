import { beforeEach, describe, expect, it } from "vitest";
import { getPersonalSpacePageData } from "./personal-space-data";
import { createPersonalNote } from "./db/personal-notes";
import { createBook } from "./db/books";
import { createLifeEntry } from "./db/life-entries";
import { __resetStoreForTests } from "./db/local-store";
import { findOrCreateStrategyTag } from "./db/strategy-tags";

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

describe("getPersonalSpacePageData", () => {
  it("joins a book-linked note with its book's title and author", async () => {
    const book = await createBook(
      USER_ID,
      bookInput({ title: "Trade Like a Stock Market Wizard", author: "Mark Minervini", status: "reading" }),
    );
    await createPersonalNote(USER_ID, {
      book_id: book.id,
      insight: "Cut losses at 7-8%",
      page_ref: null,
      strategy_tag_name: null,
    });

    const data = await getPersonalSpacePageData(USER_ID);
    expect(data.books).toHaveLength(1);
    expect(data.notes).toHaveLength(1);
    expect(data.notes[0].bookTitle).toBe("Trade Like a Stock Market Wizard");
    expect(data.notes[0].bookAuthor).toBe("Mark Minervini");
  });

  it("leaves bookTitle/bookAuthor null for a note with no book", async () => {
    await createPersonalNote(USER_ID, {
      book_id: null,
      insight: "Where I want to be in 5 years",
      page_ref: null,
      strategy_tag_name: null,
    });

    const data = await getPersonalSpacePageData(USER_ID);
    expect(data.notes[0].bookTitle).toBeNull();
    expect(data.notes[0].bookAuthor).toBeNull();
  });

  it("only returns this user's own Strategy Tag names for the datalist", async () => {
    await findOrCreateStrategyTag(USER_ID, "Stage 2 Breakout");
    await findOrCreateStrategyTag("other-user-id", "Someone else's tag");

    const data = await getPersonalSpacePageData(USER_ID);
    expect(data.strategyTagNames).toEqual(["Stage 2 Breakout"]);
  });

  it("groups life entries by category and leaves empty categories as []", async () => {
    await createLifeEntry(USER_ID, entryInput({ title: "Japan" }));
    await createLifeEntry(USER_ID, entryInput({ title: "Peru" }));
    await createLifeEntry(USER_ID, entryInput({ category: "dream", title: "Run a marathon" }));

    const data = await getPersonalSpacePageData(USER_ID);
    expect(data.lifeEntriesByCategory.travel.map((e) => e.title)).toEqual(["Japan", "Peru"]);
    expect(data.lifeEntriesByCategory.dream.map((e) => e.title)).toEqual(["Run a marathon"]);
    expect(data.lifeEntriesByCategory.wishlist).toEqual([]);
    expect(data.lifeEntriesByCategory.life).toEqual([]);
    expect(data.lifeEntriesByCategory.things_to_experience).toEqual([]);
  });

  it("keeps life entries private to their owner", async () => {
    await createLifeEntry(USER_ID, entryInput({ title: "Mine" }));
    await createLifeEntry("other-user-id", entryInput({ title: "Not mine" }));

    const data = await getPersonalSpacePageData(USER_ID);
    expect(data.lifeEntriesByCategory.travel).toHaveLength(1);
    expect(data.lifeEntriesByCategory.travel[0].title).toBe("Mine");
  });
});
