import { beforeEach, describe, expect, it } from "vitest";
import { createPersonalNote, deletePersonalNote, listAllPersonalNotes, updatePersonalNote } from "./personal-notes";
import { createBook } from "./books";
import { __resetStoreForTests } from "./local-store";

const USER_ID = "praveen2013p@gmail.com";

beforeEach(async () => {
  await __resetStoreForTests();
});

function noteInput(overrides: Partial<Parameters<typeof createPersonalNote>[1]> = {}) {
  return {
    book_id: null,
    insight: "Volume confirms the breakout",
    page_ref: "p. 42",
    strategy_tag_name: "Stage 2 Breakout",
    ...overrides,
  };
}

describe("personal notes", () => {
  it("creates and lists notes, oldest first", async () => {
    await createPersonalNote(USER_ID, noteInput({ insight: "First insight" }));
    await createPersonalNote(USER_ID, noteInput({ insight: "Second insight" }));
    const notes = await listAllPersonalNotes(USER_ID);
    expect(notes.map((n) => n.insight)).toEqual(["First insight", "Second insight"]);
  });

  it("is private - never mixes up notes between users", async () => {
    await createPersonalNote(USER_ID, noteInput());
    await createPersonalNote("other@example.com", noteInput({ insight: "Someone else's note" }));
    expect(await listAllPersonalNotes(USER_ID)).toHaveLength(1);
  });

  it("allows a note with no book, page reference or strategy tag - a life goal or study note isn't about a book", async () => {
    const note = await createPersonalNote(
      USER_ID,
      noteInput({ book_id: null, page_ref: null, strategy_tag_name: null }),
    );
    expect(note.book_id).toBeNull();
    expect(note.page_ref).toBeNull();
    expect(note.strategy_tag_name).toBeNull();
  });

  it("allows a note linked to a book", async () => {
    const book = await createBook(USER_ID, {
      title: "Book A",
      author: null,
      status: null,
      genre: null,
      total_pages: null,
    });
    const note = await createPersonalNote(USER_ID, noteInput({ book_id: book.id }));
    expect(note.book_id).toBe(book.id);
  });

  it("updates a note's editable fields", async () => {
    const note = await createPersonalNote(USER_ID, noteInput());
    const updated = await updatePersonalNote(USER_ID, note.id, { insight: "Revised insight" });
    expect(updated?.insight).toBe("Revised insight");
  });

  it("never updates another user's note", async () => {
    const note = await createPersonalNote(USER_ID, noteInput());
    const result = await updatePersonalNote("other@example.com", note.id, { insight: "Hijacked" });
    expect(result).toBeNull();
  });

  it("deletes a note", async () => {
    const note = await createPersonalNote(USER_ID, noteInput());
    await deletePersonalNote(USER_ID, note.id);
    expect(await listAllPersonalNotes(USER_ID)).toHaveLength(0);
  });
});
