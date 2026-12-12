import { describe, expect, it } from "vitest";
import type { BookRow } from "@/lib/db/schema-types";
import { encodeReadDate } from "./read-date";
import {
  DEFAULT_QUOTE,
  authorShelves,
  collections,
  initials,
  libraryCounts,
  matchesBook,
  pickQuote,
  readingProgress,
  sortBooks,
} from "./books-library";

function book(p: Partial<BookRow>): BookRow {
  return {
    id: p.title ?? "x",
    user_id: "u",
    title: "Untitled",
    author: null,
    status: null,
    rating: null,
    review: null,
    key_takeaway: null,
    genre: null,
    current_page: null,
    total_pages: null,
    finished_at: null,
    cover_url: null,
    created_at: "2026-01-01T00:00:00Z",
    ...p,
  };
}

const lib = [
  book({ title: "Deep Work", author: "Cal Newport", genre: "Productivity", status: "reading", current_page: 30, total_pages: 100, created_at: "2026-03-01T00:00:00Z" }),
  book({ title: "Atomic Habits", author: "James Clear", genre: "Productivity", status: "finished", rating: 5, finished_at: encodeReadDate(2024, 6), created_at: "2026-02-01T00:00:00Z" }),
  book({ title: "The Intelligent Investor", author: "Benjamin Graham", genre: "Investing", status: "finished", rating: 4, finished_at: encodeReadDate(2025), key_takeaway: "Margin of safety beats prediction." }),
  book({ title: "Range", author: "David Epstein", status: "want_to_read", created_at: "2026-04-01T00:00:00Z" }),
  book({ title: "So Good They Can't Ignore You", author: "Cal Newport", genre: "Productivity", status: "want_to_read" }),
];

describe("books library helpers", () => {
  it("progress only while reading with pages", () => {
    expect(readingProgress(lib[0])).toBe(30);
    expect(readingProgress(lib[1])).toBeNull();
    expect(readingProgress(book({ status: "reading", current_page: 500, total_pages: 100 }))).toBe(100);
  });

  it("searches title, author, genre, takeaway and extra text", () => {
    expect(matchesBook(lib[2], "margin")).toBe(true);
    expect(matchesBook(lib[0], "newport")).toBe(true);
    expect(matchesBook(lib[3], "productivity")).toBe(false);
    expect(matchesBook(lib[3], "generalists", ["Generalists win in wicked worlds"])).toBe(true);
    expect(matchesBook(lib[3], "  ")).toBe(true);
  });

  it("sorts every way without mutating", () => {
    const copy = [...lib];
    expect(sortBooks(lib, "recent")[0].title).toBe("Range");
    expect(sortBooks(lib, "title")[0].title).toBe("Atomic Habits");
    expect(sortBooks(lib, "author")[0].author).toBe("Benjamin Graham");
    expect(sortBooks(lib, "read").map((b) => b.title).slice(0, 2)).toEqual(["The Intelligent Investor", "Atomic Habits"]);
    expect(sortBooks(lib, "rating")[0].title).toBe("Atomic Habits");
    expect(sortBooks(lib, "progress")[0].title).toBe("Deep Work");
    expect(lib).toEqual(copy);
  });

  it("collections come from genres, Others last", () => {
    const c = collections(lib);
    expect(c.map((x) => x.name)).toEqual(["Productivity", "Investing", "Others"]);
    expect(c[0]).toMatchObject({ finished: 1, reading: 1 });
  });

  it("authors grouped, most books first", () => {
    const a = authorShelves(lib);
    expect(a[0].name).toBe("Cal Newport");
    expect(a[0].books).toHaveLength(2);
    expect(initials("Morgan Housel")).toBe("MH");
    expect(initials("Plato")).toBe("PL");
  });

  it("quote card uses the reader's own words, else a default", () => {
    expect(pickQuote(lib, [], 3)).toEqual({ text: "Margin of safety beats prediction.", source: "The Intelligent Investor" });
    expect(pickQuote([], [], 1)).toEqual(DEFAULT_QUOTE);
    const notes = [{ insight: "Short", bookTitle: "X", book_id: "x" }];
    expect(pickQuote([], notes, 1)).toEqual(DEFAULT_QUOTE);
  });

  it("counts", () => {
    expect(libraryCounts(lib)).toEqual({ total: 5, reading: 1, toRead: 2, finished: 2, favourites: 1, collections: 3 });
  });
});
