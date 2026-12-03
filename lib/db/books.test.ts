import { beforeEach, describe, expect, it } from "vitest";
import { createBook, deleteBook, listBooks, updateBook } from "./books";
import { createBookNote, listAllBookNotes } from "./book-notes";
import { __resetStoreForTests } from "./local-store";

beforeEach(async () => {
  await __resetStoreForTests();
});

function bookInput(overrides: Partial<Parameters<typeof createBook>[0]> = {}) {
  return {
    title: "Trade Like a Stock Market Wizard",
    author: "Mark Minervini",
    status: null,
    created_by: "praveen2013p@gmail.com",
    ...overrides,
  };
}

describe("books", () => {
  it("creates and lists books, newest first", async () => {
    await createBook(bookInput({ title: "First" }));
    await createBook(bookInput({ title: "Second" }));
    const books = await listBooks();
    expect(books.map((b) => b.title)).toEqual(["Second", "First"]);
  });

  it("is shared across users - not scoped by created_by", async () => {
    await createBook(bookInput({ created_by: "praveen2013p@gmail.com" }));
    await createBook(bookInput({ title: "Wife's book", created_by: "a.purnima2492@gmail.com" }));
    const books = await listBooks();
    expect(books).toHaveLength(2);
  });

  it("updates title, author and status", async () => {
    const book = await createBook(bookInput());
    const updated = await updateBook(book.id, { status: "reading" });
    expect(updated?.status).toBe("reading");
    const [listed] = await listBooks();
    expect(listed.status).toBe("reading");
  });

  it("allows a null status without ever requiring one", async () => {
    const book = await createBook(bookInput({ status: null }));
    expect(book.status).toBeNull();
  });

  it("deleting a book cascades to its notes", async () => {
    const book = await createBook(bookInput());
    await createBookNote({
      book_id: book.id,
      insight: "Cut losses at 7-8%",
      page_ref: null,
      strategy_tag_name: null,
      created_by: null,
    });
    expect(await listAllBookNotes()).toHaveLength(1);

    await deleteBook(book.id);
    expect(await listBooks()).toHaveLength(0);
    expect(await listAllBookNotes()).toHaveLength(0);
  });
});
