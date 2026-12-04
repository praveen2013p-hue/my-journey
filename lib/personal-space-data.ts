/**
 * Server-side data assembly for the Personal Space page (direct ask).
 * Mirrors the pattern in lib/capital-tracker-data.ts: this does the DB
 * reads and joins, the page component just renders.
 */

import { listBooks } from "./db/books";
import { listLifeEntries } from "./db/life-entries";
import { listAllPersonalNotes } from "./db/personal-notes";
import type { BookRow, LifeEntryCategory, LifeEntryRow, PersonalNoteRow } from "./db/schema-types";
import { listStrategyTags } from "./db/strategy-tags";
import { getYearInReviewData, type YearInReviewData } from "./year-in-review-data";

export interface PersonalNoteWithBook extends PersonalNoteRow {
  bookTitle: string | null;
  bookAuthor: string | null;
}

export const LIFE_ENTRY_CATEGORIES: LifeEntryCategory[] = [
  "travel",
  "wishlist",
  "dream",
  "life",
  "things_to_experience",
];

export interface PersonalSpacePageData {
  books: BookRow[];
  notes: PersonalNoteWithBook[];
  strategyTagNames: string[];
  lifeEntriesByCategory: Record<LifeEntryCategory, LifeEntryRow[]>;
  yearInReview: YearInReviewData;
}

export async function getPersonalSpacePageData(userId: string): Promise<PersonalSpacePageData> {
  const [books, notes, strategyTags, lifeEntries] = await Promise.all([
    listBooks(userId),
    listAllPersonalNotes(userId),
    listStrategyTags(userId),
    listLifeEntries(userId),
  ]);

  const bookById = new Map(books.map((b) => [b.id, b]));
  const notesWithBook: PersonalNoteWithBook[] = notes.map((n) => {
    const book = n.book_id ? bookById.get(n.book_id) : undefined;
    return { ...n, bookTitle: book?.title ?? null, bookAuthor: book?.author ?? null };
  });

  const lifeEntriesByCategory = Object.fromEntries(
    LIFE_ENTRY_CATEGORIES.map((category) => [category, lifeEntries.filter((e) => e.category === category)]),
  ) as Record<LifeEntryCategory, LifeEntryRow[]>;

  const yearInReview = await getYearInReviewData(userId, books, lifeEntriesByCategory);

  return {
    books,
    notes: notesWithBook,
    strategyTagNames: strategyTags.map((t) => t.name),
    lifeEntriesByCategory,
    yearInReview,
  };
}
