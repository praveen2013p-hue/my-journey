import { beforeEach, describe, expect, it } from "vitest";
import { createBookNote, deleteBookNote, listAllBookNotes, updateBookNote } from "./book-notes";
import { createBook } from "./books";
import { __resetStoreForTests } from "./local-store";

beforeEach(async () => {
  await __resetStoreForTests();
});

function noteInput(bookId: string, overrides: Partial<Parameters<typeof createBookNote>[0]> = {}) {
  return {
    book_id: bookId,
    insight: "Volume confirms the breakout",
    page_ref: "p. 42",
    strategy_tag_name: "Stage 2 Breakout",
    created_by: "praveen2013p@gmail.com",
    ...overrides,
  };
}

describe("book notes", () => {
  it("creates and lists notes, oldest first", async () => {
    const book = await createBook({ title: "Book A", author: null, status: null, created_by: null });
    await createBookNote(noteInput(book.id, { insight: "First insight" }));
    await createBookNote(noteInput(book.id, { insight: "Second insight" }));
    const notes = await listAllBookNotes();
    expect(notes.map((n) => n.insight)).toEqual(["First insight", "Second insight"]);
  });

  it("lists notes across every book, not scoped to one", async () => {
    const bookA = await createBook({ title: "Book A", author: null, status: null, created_by: null });
    const bookB = await createBook({ title: "Book B", author: null, status: null, created_by: null });
    await createBookNote(noteInput(bookA.id));
    await createBookNote(noteInput(bookB.id));
    expect(await listAllBookNotes()).toHaveLength(2);
  });

  it("allows a note with no page reference or strategy tag", async () => {
    const book = await createBook({ title: "Book A", author: null, status: null, created_by: null });
    const note = await createBookNote(noteInput(book.id, { page_ref: null, strategy_tag_name: null }));
    expect(note.page_ref).toBeNull();
    expect(note.strategy_tag_name).toBeNull();
  });

  it("updates a note's editable fields", async () => {
    const book = await createBook({ title: "Book A", author: null, status: null, created_by: null });
    const note = await createBookNote(noteInput(book.id));
    const updated = await updateBookNote(note.id, { insight: "Revised insight" });
    expect(updated?.insight).toBe("Revised insight");
  });

  it("deletes a note", async () => {
    const book = await createBook({ title: "Book A", author: null, status: null, created_by: null });
    const note = await createBookNote(noteInput(book.id));
    await deleteBookNote(note.id);
    expect(await listAllBookNotes()).toHaveLength(0);
  });
});
