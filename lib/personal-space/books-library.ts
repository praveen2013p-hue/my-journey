/**
 * Pure helpers for the Books "digital library" (Dec 2026 redesign): search,
 * sort, collections (from each book's genre), authors and the quote card.
 * Everything comes from data the books and notes already hold - no new
 * columns.
 */

import type { BookRow } from "../db/schema-types";
import { decodeReadDate } from "./read-date";

export type BookSort = "recent" | "title" | "author" | "read" | "rating" | "progress";

export const SORT_LABELS: Record<BookSort, string> = {
  recent: "Recently added",
  title: "Title A–Z",
  author: "Author A–Z",
  read: "Recently read",
  rating: "Highest rated",
  progress: "Reading progress",
};

export const UNSORTED_COLLECTION = "Others";

/** Percent read (0-100) while a book is being read and has page numbers; else null. */
export function readingProgress(book: Pick<BookRow, "status" | "current_page" | "total_pages">): number | null {
  if (book.status !== "reading" || !book.total_pages || book.current_page == null) return null;
  return Math.max(0, Math.min(100, Math.round((book.current_page / book.total_pages) * 100)));
}

/** Matches title, author, genre or the book's one big takeaway; extra text (its notes) can be passed in. */
export function matchesBook(book: BookRow, query: string, extra: string[] = []): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = [book.title, book.author, book.genre, book.key_takeaway, book.review, ...extra];
  return hay.some((t) => t?.toLowerCase().includes(q));
}

function readKey(b: BookRow): number {
  const d = decodeReadDate(b.finished_at);
  if (!d) return -Infinity;
  return d.year * 10000 + (d.month ?? 0) * 100 + (d.day ?? 0);
}

/** A new, sorted copy. Ties fall back to title so the order never jumps around. */
export function sortBooks(books: BookRow[], by: BookSort): BookRow[] {
  const byTitle = (a: BookRow, b: BookRow) => a.title.localeCompare(b.title);
  const list = [...books];
  switch (by) {
    case "title":
      return list.sort(byTitle);
    case "author":
      return list.sort(
        (a, b) => (a.author ?? "￿").localeCompare(b.author ?? "￿") || byTitle(a, b),
      );
    case "read":
      return list.sort((a, b) => readKey(b) - readKey(a) || byTitle(a, b));
    case "rating":
      return list.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || byTitle(a, b));
    case "progress":
      return list.sort((a, b) => (readingProgress(b) ?? -1) - (readingProgress(a) ?? -1) || byTitle(a, b));
    case "recent":
    default:
      return list.sort((a, b) => b.created_at.localeCompare(a.created_at) || byTitle(a, b));
  }
}

export interface Collection {
  name: string;
  books: BookRow[];
  finished: number;
  reading: number;
}

/** One collection per genre (books with no genre go to "Others", last); biggest first. */
export function collections(books: BookRow[]): Collection[] {
  const map = new Map<string, BookRow[]>();
  for (const b of books) {
    const key = b.genre?.trim() || UNSORTED_COLLECTION;
    map.set(key, [...(map.get(key) ?? []), b]);
  }
  return [...map.entries()]
    .map(([name, list]) => ({
      name,
      books: list,
      finished: list.filter((b) => b.status === "finished").length,
      reading: list.filter((b) => b.status === "reading").length,
    }))
    .sort((a, b) => {
      if (a.name === UNSORTED_COLLECTION) return 1;
      if (b.name === UNSORTED_COLLECTION) return -1;
      return b.books.length - a.books.length || a.name.localeCompare(b.name);
    });
}

export interface AuthorShelf {
  name: string;
  books: BookRow[];
  finished: number;
  avgRating: number | null;
}

/** Authors with how many of their books are in the library; most books first. Books without an author are left out. */
export function authorShelves(books: BookRow[]): AuthorShelf[] {
  const map = new Map<string, BookRow[]>();
  for (const b of books) {
    const name = b.author?.trim();
    if (!name) continue;
    map.set(name, [...(map.get(name) ?? []), b]);
  }
  return [...map.entries()]
    .map(([name, list]) => {
      const rated = list.filter((b) => b.rating);
      return {
        name,
        books: list,
        finished: list.filter((b) => b.status === "finished").length,
        avgRating: rated.length ? rated.reduce((s, b) => s + (b.rating ?? 0), 0) / rated.length : null,
      };
    })
    .sort((a, b) => b.books.length - a.books.length || a.name.localeCompare(b.name));
}

/** Up to two initials for an author avatar ("Morgan Housel" -> "MH"). */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export interface LibraryQuote {
  text: string;
  source: string;
}

export const DEFAULT_QUOTE: LibraryQuote = {
  text: "A lifelong library for learning, wealth, health and a better life.",
  source: "My library",
};

/**
 * The quote card shows the reader's own words: a book's key takeaway or a
 * note written under a book, picked by `seed` (e.g. the day number) so it
 * changes daily but not on every render.
 */
export function pickQuote(
  books: BookRow[],
  notes: Array<{ insight: string; bookTitle?: string | null; book_id: string | null }>,
  seed: number,
): LibraryQuote {
  const pool: LibraryQuote[] = [];
  for (const b of books) {
    const t = b.key_takeaway?.trim();
    if (t && t.length <= 240) pool.push({ text: t, source: b.title });
  }
  for (const n of notes) {
    const t = n.insight.trim();
    if (n.book_id && n.bookTitle && t.length >= 20 && t.length <= 240) pool.push({ text: t, source: n.bookTitle });
  }
  if (!pool.length) return DEFAULT_QUOTE;
  return pool[Math.abs(Math.floor(seed)) % pool.length];
}

export interface LibraryCounts {
  total: number;
  reading: number;
  toRead: number;
  finished: number;
  favourites: number;
  collections: number;
}

export function libraryCounts(books: BookRow[]): LibraryCounts {
  return {
    total: books.length,
    reading: books.filter((b) => b.status === "reading").length,
    toRead: books.filter((b) => b.status === "want_to_read").length,
    finished: books.filter((b) => b.status === "finished").length,
    favourites: books.filter((b) => b.rating === 5).length,
    collections: new Set(books.map((b) => b.genre?.trim() || UNSORTED_COLLECTION)).size,
  };
}
