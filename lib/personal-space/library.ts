/**
 * Pure helpers for the Books "library" view: each book becomes a spine
 * with a stable look (cloth colour, height, thickness, band style) derived
 * from its own data, so the same book always looks the same on the shelf.
 * No I/O, no cover images fetched from anywhere.
 */

import type { BookRow } from "../db/schema-types";
import { decodeReadDate, readYear } from "./read-date";

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Deep, cloth-bound library colours: oxblood, bottle green, navy, tan, plum, slate, mustard, teal. */
const CLOTH = [
  { base: "#6b1f24", ink: "#f2dfb0" },
  { base: "#1f4a3a", ink: "#e9d9a6" },
  { base: "#1c2c4c", ink: "#e8d7a3" },
  { base: "#9a6a3a", ink: "#2a1a0c" },
  { base: "#4a2445", ink: "#efd9a8" },
  { base: "#3b4650", ink: "#eadcb4" },
  { base: "#b8892c", ink: "#2b1d08" },
  { base: "#1d5560", ink: "#f0e0b5" },
  { base: "#2b2b2b", ink: "#d9b75e" },
  { base: "#e4d6b8", ink: "#3a2a14" },
];

export type SpineBand = "double" | "single" | "block" | "none";

export interface SpineStyle {
  color: string;
  ink: string;
  /** px */
  height: number;
  /** px */
  width: number;
  band: SpineBand;
  /** Slight lean for a lived-in shelf; 0 for most books. */
  tilt: number;
}

export function spineStyle(book: Pick<BookRow, "id" | "title" | "total_pages">): SpineStyle {
  const h = hash(`${book.id}:${book.title}`);
  const cloth = CLOTH[h % CLOTH.length];
  const pages = book.total_pages ?? 180 + (h % 260);
  const width = Math.round(Math.min(58, Math.max(26, 18 + pages / 14)));
  const height = 150 + ((h >>> 4) % 46);
  const bands: SpineBand[] = ["double", "single", "block", "none"];
  const band = bands[(h >>> 9) % bands.length];
  const tilt = 0;
  return { color: cloth.base, ink: cloth.ink, height, width, band, tilt };
}

/** Packs items into shelf rows that each fit `rowWidth` px (at least one item per row). */
export function packShelves<T>(items: T[], widthOf: (item: T) => number, rowWidth: number, gap = 3): T[][] {
  const rows: T[][] = [];
  let row: T[] = [];
  let used = 0;
  for (const item of items) {
    const w = widthOf(item) + gap;
    if (row.length && used + w > rowWidth) {
      rows.push(row);
      row = [];
      used = 0;
    }
    row.push(item);
    used += w;
  }
  if (row.length) rows.push(row);
  return rows;
}

export type ShelfGrouping = "status" | "year" | "genre" | "author";

export interface Shelf {
  key: string;
  label: string;
  books: BookRow[];
}

const STATUS_SHELVES: Array<{ key: string; label: string }> = [
  { key: "reading", label: "Currently reading" },
  { key: "want_to_read", label: "To read" },
  { key: "finished", label: "Finished" },
  { key: "none", label: "Unsorted" },
];

/** Groups books into labelled shelves - like the brass label plates on a real library case. */
export function groupShelves(books: BookRow[], by: ShelfGrouping): Shelf[] {
  if (by === "year") return yearShelves(books);
  if (by === "status") {
    return STATUS_SHELVES.map(({ key, label }) => ({
      key,
      label,
      books: books.filter((b) => (b.status ?? "none") === key),
    })).filter((s) => s.books.length > 0);
  }
  const map = new Map<string, BookRow[]>();
  for (const b of books) {
    const raw = by === "genre" ? b.genre : b.author;
    const key = raw?.trim() || (by === "genre" ? "Uncategorised" : "Unknown author");
    const list = map.get(key) ?? [];
    list.push(b);
    map.set(key, list);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, list]) => ({
      key,
      label: key,
      books: list.sort((x, y) => x.title.localeCompare(y.title)),
    }));
}

/** Sort key inside a year: books with a month/day first-to-last, year-only ones at the end. */
function readOrder(b: BookRow): string {
  const d = decodeReadDate(b.finished_at);
  if (!d) return "9999";
  return `${d.month ? String(d.month).padStart(2, "0") : "13"}${d.day ? String(d.day).padStart(2, "0") : "32"}`;
}

/**
 * One shelf per year read, newest year first. Only finished books have a
 * year; finished books with no date yet sit on a last "Year not set" shelf.
 */
export function yearShelves(books: BookRow[]): Shelf[] {
  const map = new Map<number, BookRow[]>();
  const undated: BookRow[] = [];
  for (const b of books) {
    if (b.status !== "finished") continue;
    const y = readYear(b.finished_at);
    if (y == null) undated.push(b);
    else map.set(y, [...(map.get(y) ?? []), b]);
  }
  const shelves: Shelf[] = [...map.entries()]
    .sort(([a], [b]) => b - a)
    .map(([y, list]) => ({
      key: String(y),
      label: String(y),
      books: list.sort((x, z) => readOrder(x).localeCompare(readOrder(z)) || x.title.localeCompare(z.title)),
    }));
  if (undated.length) shelves.push({ key: "undated", label: "Year not set", books: undated });
  return shelves;
}

/** Books finished per year, oldest to newest, with empty years filled in, for the year strip. */
export function booksPerYear(books: BookRow[]): Array<{ year: number; count: number }> {
  const counts = new Map<number, number>();
  for (const b of books) {
    if (b.status !== "finished") continue;
    const y = readYear(b.finished_at);
    if (y != null) counts.set(y, (counts.get(y) ?? 0) + 1);
  }
  if (!counts.size) return [];
  const years = [...counts.keys()];
  const out: Array<{ year: number; count: number }> = [];
  for (let y = Math.min(...years); y <= Math.max(...years); y++) out.push({ year: y, count: counts.get(y) ?? 0 });
  return out;
}
