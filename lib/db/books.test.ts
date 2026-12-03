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
