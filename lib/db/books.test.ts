import { beforeEach, describe, expect, it } from "vitest";
import { createBook, deleteBook, listBooks, updateBook } from "./books";
import { createPersonalNote, listAllPersonalNotes } from "./personal-notes";
import { __resetStoreForTests } from "./local-store";

const USER_ID = "praveen2013p@gmail.com";

beforeEach(async () => {
  await __resetStoreForTests();
});

function bookInput(overrides: Partial<Parameters<typeof createBook>[1]> = {}) {
  return {
    title: "Trade Like a Stock Market Wizard",
    author: "Mark Minervini",
    status: null,
    genre: null,
    total_pages: null,
    ...overrides,
  };
}

describe("books", () => {
  it("creates and lists books, newest first", async () => {
    await createBook(USER_ID, bookInput({ title: "First" }));
    await createBook(USER_ID, bookInput({ title: "Second" }));
    const books = await listBooks(USER_ID);
    expect(books.map((b) => b.title)).toEqual(["Second", "First"]);
  });

  it("is private - never mixes up books between users", async () => {
    await createBook(USER_ID, bookInput());
    await createBook("other@example.com", bookInput({ title: "Someone else's book" }));
    const books = await listBooks(USER_ID);
    expect(books).toHaveLength(1);
    expect(books[0].title).toBe("Trade Like a Stock Market Wizard");
  });

  it("updates title, author and status", async () => {
    const book = await createBook(USER_ID, bookInput());
    const updated = await updateBook(USER_ID, book.id, { status: "reading" });
    expect(updated?.status).toBe("reading");
    const [listed] = await listBooks(USER_ID);
    expect(listed.status).toBe("reading");
  });

  it("never updates another user's book", async () => {
    const book = await createBook(USER_ID, bookInput());
    const result = await updateBook("other@example.com", book.id, { status: "finished" });
    expect(result).toBeNull();
  });

  it("allows a null status without ever requiring one", async () => {
    const book = await createBook(USER_ID, bookInput({ status: null }));
    expect(book.status).toBeNull();
  });

  it("stores genre and total_pages on create", async () => {
    const book = await createBook(USER_ID, bookInput({ genre: "Trading", total_pages: 320 }));
    expect(book.genre).toBe("Trading");
    expect(book.total_pages).toBe(320);
    expect(book.rating).toBeNull();
    expect(book.review).toBeNull();
    expect(book.key_takeaway).toBeNull();
    expect(book.current_page).toBeNull();
  });

  it("updates rating, review, key_takeaway, genre and current_page", async () => {
    const book = await createBook(USER_ID, bookInput());
    const updated = await updateBook(USER_ID, book.id, {
      rating: 5,
      review: "Loved it",
      key_takeaway: "Cut losses fast",
      genre: "Trading",
      current_page: 42,
    });
    expect(updated?.rating).toBe(5);
    expect(updated?.review).toBe("Loved it");
    expect(updated?.key_takeaway).toBe("Cut losses fast");
    expect(updated?.genre).toBe("Trading");
    expect(updated?.current_page).toBe(42);
  });

  it("sets finished_at the first time status becomes 'finished'", async () => {
    const book = await createBook(USER_ID, bookInput());
    expect(book.finished_at).toBeNull();
    const updated = await updateBook(USER_ID, book.id, { status: "finished" });
    expect(updated?.finished_at).not.toBeNull();
  });

  it("never overwrites finished_at once set, even if status changes away and back", async () => {
    const book = await createBook(USER_ID, bookInput());
    const first = await updateBook(USER_ID, book.id, { status: "finished" });
    const firstFinishedAt = first?.finished_at;
    await updateBook(USER_ID, book.id, { status: "reading" });
    const again = await updateBook(USER_ID, book.id, { status: "finished" });
    expect(again?.finished_at).toBe(firstFinishedAt);
  });

  it("sets finished_at immediately when created with status 'finished'", async () => {
    const book = await createBook(USER_ID, bookInput({ status: "finished" }));
    expect(book.finished_at).not.toBeNull();
  });

  it("keeps a back-dated read date given on create or edit", async () => {
    const book = await createBook(USER_ID, bookInput({ status: "finished", finished_at: "2019-01-01T12:00:01.001Z" }));
    expect(book.finished_at).toBe("2019-01-01T12:00:01.001Z");
    const edited = await updateBook(USER_ID, book.id, { finished_at: "2021-03-01T12:00:02.002Z" });
    expect(edited?.finished_at).toBe("2021-03-01T12:00:02.002Z");
    const cleared = await updateBook(USER_ID, book.id, { finished_at: null });
    expect(cleared?.finished_at).toBeNull();
  });

  it("deleting a book cascades to its notes", async () => {
    const book = await createBook(USER_ID, bookInput());
    await createPersonalNote(USER_ID, {
      book_id: book.id,
      insight: "Cut losses at 7-8%",
      page_ref: null,
      strategy_tag_name: null,
    });
    expect(await listAllPersonalNotes(USER_ID)).toHaveLength(1);

    await deleteBook(USER_ID, book.id);
    expect(await listBooks(USER_ID)).toHaveLength(0);
    expect(await listAllPersonalNotes(USER_ID)).toHaveLength(0);
  });
});
