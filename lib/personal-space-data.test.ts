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

describe("getPersonalSpacePageData", () => {
  it("joins a book-linked note with its book's title and author", async () => {
    const book = await createBook(USER_ID, {
      title: "Trade Like a Stock Market Wizard",
      author: "Mark Minervini",
      status: "reading",
    });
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
    await createLifeEntry(USER_ID, { category: "travel", title: "Japan", note: null });
    await createLifeEntry(USER_ID, { category: "travel", title: "Peru", note: null });
    await createLifeEntry(USER_ID, { category: "dream", title: "Run a marathon", note: null });

    const data = await getPersonalSpacePageData(USER_ID);
    expect(data.lifeEntriesByCategory.travel.map((e) => e.title)).toEqual(["Japan", "Peru"]);
    expect(data.lifeEntriesByCategory.dream.map((e) => e.title)).toEqual(["Run a marathon"]);
    expect(data.lifeEntriesByCategory.wishlist).toEqual([]);
    expect(data.lifeEntriesByCategory.life).toEqual([]);
    expect(data.lifeEntriesByCategory.things_to_experience).toEqual([]);
  });

  it("keeps life entries private to their owner", async () => {
    await createLifeEntry(USER_ID, { category: "travel", title: "Mine", note: null });
    await createLifeEntry("other-user-id", { category: "travel", title: "Not mine", note: null });

    const data = await getPersonalSpacePageData(USER_ID);
    expect(data.lifeEntriesByCategory.travel).toHaveLength(1);
    expect(data.lifeEntriesByCategory.travel[0].title).toBe("Mine");
  });
});
