/**
 * Server-side data assembly for the Personal Space page (direct ask).
 * Mirrors the pattern in lib/capital-tracker-data.ts: this does the DB
 * reads and joins, the page component just renders.
 */

import { listBooks } from "./db/books";
import { listAllPersonalNotes } from "./db/personal-notes";
import type { BookRow, PersonalNoteRow } from "./db/schema-types";
import { listStrategyTags } from "./db/strategy-tags";

export interface PersonalNoteWithBook extends PersonalNoteRow {
  bookTitle: string | null;
  bookAuthor: string | null;
}

export interface PersonalSpacePageData {
  books: BookRow[];
  notes: PersonalNoteWithBook[];
  strategyTagNames: string[];
}

export async function getPersonalSpacePageData(userId: string): Promise<PersonalSpacePageData> {
  const [books, notes, strategyTags] = await Promise.all([
    listBooks(userId),
    listAllPersonalNotes(userId),
    listStrategyTags(userId),
  ]);

  const bookById = new Map(books.map((b) => [b.id, b]));
  const notesWithBook: PersonalNoteWithBook[] = notes.map((n) => {
    const book = n.book_id ? bookById.get(n.book_id) : undefined;
    return { ...n, bookTitle: book?.title ?? null, bookAuthor: book?.author ?? null };
  });

  return {
    books,
    notes: notesWithBook,
    strategyTagNames: strategyTags.map((t) => t.name),
  };
}
