/**
 * Server-side data assembly for the Book Notes page (direct ask). Mirrors
 * the pattern in lib/capital-tracker-data.ts: this does the DB reads and
 * joins, the page component just renders.
 */

import { listBooks } from "./db/books";
import { listAllBookNotes } from "./db/book-notes";
import type { BookNoteRow, BookRow } from "./db/schema-types";
import { listStrategyTags } from "./db/strategy-tags";

export interface BookNoteWithBook extends BookNoteRow {
  bookTitle: string;
  bookAuthor: string | null;
}

export interface BookNotesPageData {
  books: BookRow[];
  notes: BookNoteWithBook[];
  /** The logged-in user's own Strategy Tag names, for the pick-or-type datalist - doesn't merge the other user's tags (BRIEF-level simplification, direct ask said "match by name" not "show every possible name"). */
  strategyTagNames: string[];
}

export async function getBookNotesPageData(userId: string): Promise<BookNotesPageData> {
  const [books, notes, strategyTags] = await Promise.all([
    listBooks(),
    listAllBookNotes(),
    listStrategyTags(userId),
  ]);

  const bookById = new Map(books.map((b) => [b.id, b]));
  const notesWithBook: BookNoteWithBook[] = notes.map((n) => {
    const book = bookById.get(n.book_id);
    return { ...n, bookTitle: book?.title ?? "Unknown book", bookAuthor: book?.author ?? null };
  });

  return {
    books,
    notes: notesWithBook,
    strategyTagNames: strategyTags.map((t) => t.name),
  };
}
