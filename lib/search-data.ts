/**
 * Universal search across the app's own data (direct ask: "make the website
 * more useful" -> one search bar instead of hunting through tabs). Reads
 * the same repositories every page already uses - no new tables, no search
 * index, just a case-insensitive substring match since this is a
 * single-user data set, not a search-engine-scale problem.
 */

import { listBooks } from "./db/books";
import { listLifeEntries } from "./db/life-entries";
import { listAllPersonalNotes } from "./db/personal-notes";
import { parseWordNoteRef } from "./inspiration/daily";
import type { LifeEntryCategory } from "./db/schema-types";
import { listTradeExecutions } from "./db/trade-executions";

export type SearchResultType = "trade" | "book" | "life_entry" | "note";

export interface SearchResult {
  id: string;
  type: SearchResultType;
  title: string;
  subtitle: string;
  href: string;
}

const CATEGORY_LABELS: Record<LifeEntryCategory, string> = {
  travel: "Travel",
  wishlist: "Wishlist",
  dream: "Dream",
  life: "Life",
  things_to_experience: "Things to Experience",
  financial_plan: "Financial Plan",
  next_action: "Next Actions",
};

const MAX_RESULTS = 30;
const MIN_QUERY_LENGTH = 2;

export async function searchEverything(userId: string, rawQuery: string): Promise<SearchResult[]> {
  const q = rawQuery.trim().toLowerCase();
  if (q.length < MIN_QUERY_LENGTH) return [];

  const [usExecutions, inExecutions, books, lifeEntries, notes] = await Promise.all([
    listTradeExecutions(userId, "US"),
    listTradeExecutions(userId, "IN"),
    listBooks(userId),
    listLifeEntries(userId),
    listAllPersonalNotes(userId),
  ]);

  const results: SearchResult[] = [];

  for (const exec of [...usExecutions, ...inExecutions]) {
    if (!exec.symbol.toLowerCase().includes(q)) continue;
    results.push({
      id: `trade-${exec.id}`,
      type: "trade",
      title: `${exec.symbol} - ${exec.side === "buy" ? "Buy" : "Sell"} ${exec.qty} @ ${exec.price}`,
      subtitle: `${exec.market === "US" ? "US" : "India"} Market · ${exec.date}`,
      href: exec.market === "US" ? "/us-market-business" : "/in-market-business",
    });
  }

  for (const book of books) {
    const haystack = `${book.title} ${book.author ?? ""} ${book.genre ?? ""}`.toLowerCase();
    if (!haystack.includes(q)) continue;
    results.push({
      id: `book-${book.id}`,
      type: "book",
      title: book.title,
      subtitle: book.author ?? "Book",
      href: "/personal-space?tab=books",
    });
  }

  for (const entry of lifeEntries) {
    const haystack = `${entry.title} ${entry.note ?? ""} ${entry.location ?? ""} ${entry.category_tag ?? ""}`.toLowerCase();
    if (!haystack.includes(q)) continue;
    results.push({
      id: `entry-${entry.id}`,
      type: "life_entry",
      title: entry.title,
      subtitle: CATEGORY_LABELS[entry.category],
      href: `/personal-space?tab=${entry.category}`,
    });
  }

  for (const note of notes) {
    if (!note.insight.toLowerCase().includes(q)) continue;
    const wordRef = parseWordNoteRef(note.page_ref);
    if (wordRef) {
      results.push({
        id: `note-${note.id}`,
        type: "note",
        title: note.insight.length > 80 ? `${note.insight.slice(0, 80)}…` : note.insight,
        subtitle: `Word of the day · ${wordRef.word}`,
        href: "/dashboard#word-of-the-day",
      });
      continue;
    }
    results.push({
      id: `note-${note.id}`,
      type: "note",
      title: note.insight.length > 80 ? `${note.insight.slice(0, 80)}…` : note.insight,
      subtitle: note.strategy_tag_name ?? "Note",
      href: "/personal-space?tab=books",
    });
  }

  return results.slice(0, MAX_RESULTS);
}
