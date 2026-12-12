"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { BookRow } from "@/lib/db/schema-types";
import type { PersonalNoteWithBook } from "@/lib/personal-space-data";
import { spineStyle } from "@/lib/personal-space/library";
import { readYear } from "@/lib/personal-space/read-date";
import {
  SORT_LABELS,
  authorShelves,
  collections as buildCollections,
  initials,
  libraryCounts,
  matchesBook,
  pickQuote,
  readingProgress,
  sortBooks,
  type BookSort,
} from "@/lib/personal-space/books-library";
import { EmptyState } from "@/components/EmptyState";
import { FormSheet } from "@/components/mobile/FormSheet";
import { AddBookModal } from "./AddBookModal";
import { AddNoteModal } from "./AddNoteModal";
import { BookCover, BookDetail, FindCovers, LibraryView, YearStrip } from "./LibraryView";
import { PersonalSpaceView } from "./PersonalSpaceView";

/**
 * Books as a "digital library" (Dec 2026 redesign, after a reference
 * Praveen shared): a warm hero with the reader's own books on the shelf and
 * a big search, stat cards, tabs for each reading status, collections
 * (from genre), authors, notes and stats, and a grid / list / shelves view.
 * No new data: everything comes from the books and notes already saved.
 */

type BooksTab =
  | "library"
  | "reading"
  | "to_read"
  | "finished"
  | "favourites"
  | "collections"
  | "authors"
  | "notes"
  | "stats";
type LayoutMode = "grid" | "list" | "shelves";

const TAB_KEY = "mj.personalSpace.booksTab";
const LAYOUT_KEY = "mj.personalSpace.booksLayout";
const SORT_KEY = "mj.personalSpace.booksSort";
const TAGLINE_KEY = "mj.personalSpace.libraryTagline";
const DEFAULT_TAGLINE = "Books that build my knowledge, wealth, health, career and family legacy.";

function useStored<T extends string>(key: string, fallback: T, allowed: readonly T[]): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(fallback);
  useEffect(() => {
    try {
      const v = window.localStorage.getItem(key) as T | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (v && allowed.includes(v)) setValue(v);
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return [
    value,
    (v: T) => {
      setValue(v);
      try {
        window.localStorage.setItem(key, v);
      } catch {
        // ignore
      }
    },
  ];
}

/* ───────────────────────────── small icons ───────────────────────────── */

function Icon({ name, className = "h-5 w-5" }: { name: string; className?: string }) {
  const paths: Record<string, ReactNode> = {
    book: (
      <>
        <path d="M3 5.5C5.5 4 8.5 4 12 6c3.5-2 6.5-2 9-.5V19c-2.5-1.5-5.5-1.5-9 .5-3.5-2-6.5-2-9-.5z" />
        <path d="M12 6v13.5" />
      </>
    ),
    open: (
      <>
        <path d="M2 6c3-1.5 6.5-1.2 10 1 3.5-2.2 7-2.5 10-1v12c-3-1.5-6.5-1.2-10 1-3.5-2.2-7-2.5-10-1z" />
        <path d="M12 7v12" />
      </>
    ),
    bookmark: <path d="M6 3.5h12v17l-6-4-6 4z" />,
    check: <path d="M4.5 12.5l5 5 10-11" />,
    layers: (
      <>
        <path d="M12 3l9 5-9 5-9-5z" />
        <path d="M3 12.5l9 5 9-5" />
        <path d="M3 16.5l9 5 9-5" />
      </>
    ),
    star: <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" />,
    folder: <path d="M3 6.5a1.5 1.5 0 011.5-1.5h4.6l2 2.2h8.4A1.5 1.5 0 0121 8.7v9.8a1.5 1.5 0 01-1.5 1.5h-15A1.5 1.5 0 013 18.5z" />,
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 20.5c1.2-4 4.3-6 8-6s6.8 2 8 6" />
      </>
    ),
    note: (
      <>
        <path d="M5 3.5h10l4 4v13H5z" />
        <path d="M8.5 11h7M8.5 14.5h7M8.5 18h4" />
      </>
    ),
    chart: <path d="M4 20V10M9.5 20V4M15 20v-7M20.5 20V8" />,
    grid: (
      <>
        <rect x="4" y="4" width="6.5" height="6.5" rx="1.2" />
        <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2" />
        <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2" />
        <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2" />
      </>
    ),
    list: <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />,
    shelf: (
      <>
        <path d="M3 20.5h18" />
        <path d="M5 20V6h3v14M9.5 20V4h3v16M14.5 20.2l2.8-14 2.9.6-2.8 13.8" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="6.5" />
        <path d="M16 16l4.5 4.5" />
      </>
    ),
    pen: <path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z" />,
    back: <path d="M15 5l-7 7 7 7" />,
  };
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

/* ──────────────────────────────── hero ──────────────────────────────── */

/** Three shelves of spines drawn from the reader's own books (repeated to fill), as the hero's backdrop. */
function HeroShelves({ books }: { books: BookRow[] }) {
  const rows = useMemo(() => {
    const source: Array<Pick<BookRow, "id" | "title" | "total_pages">> = books.length
      ? books
      : Array.from({ length: 14 }, (_, i) => ({ id: `filler-${i}`, title: `Book ${i}`, total_pages: null }));
    const perRow = 46;
    return [0, 1, 2].map((r) =>
      Array.from({ length: perRow }, (_, i) => {
        const b = source[(i * 7 + r * 13) % source.length];
        const s = spineStyle({ ...b, id: `${b.id}-${r}-${i}` });
        return { key: `${r}-${i}`, color: s.color, ink: s.ink, w: Math.round(s.width * 0.62), h: 62 + ((i * 17 + r * 5) % 22), band: s.band };
      }),
    );
  }, [books]);
  return (
    <div className="ps-lib-hero-shelves" aria-hidden="true">
      {rows.map((row, ri) => (
        <div key={ri} className="ps-lib-hero-shelf">
          {row.map((s) => (
            <span
              key={s.key}
              className="ps-lib-hero-spine"
              style={{ width: s.w, height: s.h, background: s.color, color: s.ink }}
              data-band={s.band}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function LibraryHero({
  books,
  query,
  onQuery,
  actions,
}: {
  books: BookRow[];
  query: string;
  onQuery: (q: string) => void;
  actions: ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [tagline, setTagline] = useState(DEFAULT_TAGLINE);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    try {
      const t = window.localStorage.getItem(TAGLINE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (t) setTagline(t);
    } catch {
      // ignore
    }
  }, []);

  // "/" jumps to the library search, like most reading apps.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || t?.closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      inputRef.current?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  function saveTagline(next: string) {
    const t = next.trim() || DEFAULT_TAGLINE;
    setTagline(t);
    setEditing(false);
    try {
      window.localStorage.setItem(TAGLINE_KEY, t);
    } catch {
      // ignore
    }
  }

  return (
    <section className="ps-lib-hero">
      <HeroShelves books={books} />
      <span className="ps-lib-hero-lamp" aria-hidden="true" />
      <div className="ps-lib-hero-actions">{actions}</div>
      <div className="ps-lib-hero-body">
        <p className="ps-lib-hero-kicker">Personal library</p>
        <h2 className="ps-lib-hero-title">My Digital Library</h2>
        {editing ? (
          <form
            className="flex w-full max-w-xl items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              saveTagline(String(new FormData(e.currentTarget).get("tagline") ?? ""));
            }}
          >
            <input
              name="tagline"
              defaultValue={tagline}
              autoFocus
              maxLength={140}
              aria-label="Library tagline"
              className="min-h-[38px] flex-1 rounded-full border border-white/30 bg-black/30 px-4 text-sm text-white placeholder:text-white/60"
            />
            <button type="submit" className="rounded-full bg-gold px-3 py-1.5 text-sm font-semibold text-bg">
              Save
            </button>
          </form>
        ) : (
          <p className="ps-lib-hero-tagline">
            {tagline}
            <button
              type="button"
              onClick={() => setEditing(true)}
              aria-label="Edit tagline"
              className="ml-2 inline-flex align-middle text-white/55 hover:text-white"
            >
              <Icon name="pen" className="h-3.5 w-3.5" />
            </button>
          </p>
        )}
        <label className="ps-lib-search">
          <Icon name="search" className="h-5 w-5 shrink-0 text-muted" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder="Search books, authors, collections, notes…"
            aria-label="Search my library"
            className="min-w-0 flex-1 bg-transparent text-base text-text outline-none placeholder:text-muted"
          />
          <kbd className="ps-lib-kbd hidden sm:inline-flex">/</kbd>
        </label>
      </div>
    </section>
  );
}

/* ───────────────────────────── stat cards ───────────────────────────── */

function StatCards({ books, onPick }: { books: BookRow[]; onPick: (t: BooksTab) => void }) {
  const c = libraryCounts(books);
  const cards: Array<{ tab: BooksTab; icon: string; value: number; label: string }> = [
    { tab: "library", icon: "book", value: c.total, label: "Total books" },
    { tab: "reading", icon: "open", value: c.reading, label: "Reading now" },
    { tab: "to_read", icon: "bookmark", value: c.toRead, label: "To read" },
    { tab: "finished", icon: "check", value: c.finished, label: "Completed" },
    { tab: "collections", icon: "layers", value: c.collections, label: "Collections" },
  ];
  return (
    <div className="ps-lib-stats">
      {cards.map((card) => (
        <button key={card.tab} type="button" onClick={() => onPick(card.tab)} className="ps-lib-stat">
          <span className="ps-lib-stat-icon">
            <Icon name={card.icon} className="h-6 w-6" />
          </span>
          <span className="min-w-0 text-left">
            <span className="block font-serif text-2xl font-semibold leading-none text-text">{card.value}</span>
            <span className="mt-1 block truncate text-sm text-muted">{card.label}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

/* ───────────────────────────── book tiles ───────────────────────────── */

function StatusLine({ book }: { book: BookRow }) {
  const pct = readingProgress(book);
  if (book.status === "reading") {
    return pct != null ? (
      <div className="flex items-center gap-2">
        <span className="ps-lib-progress">
          <span style={{ width: `${pct}%` }} />
        </span>
        <span className="text-xs font-medium text-muted">{pct}%</span>
      </div>
    ) : (
      <span className="ps-lib-status text-gold-light">
        <Icon name="open" className="h-4 w-4" /> Reading
      </span>
    );
  }
  if (book.status === "finished") {
    const y = readYear(book.finished_at);
    return (
      <span className="ps-lib-status text-pos">
        <Icon name="check" className="h-4 w-4" /> Completed{y ? ` · ${y}` : ""}
      </span>
    );
  }
  if (book.status === "want_to_read") {
    return (
      <span className="ps-lib-status text-muted">
        <Icon name="bookmark" className="h-4 w-4" /> To read
      </span>
    );
  }
  return <span className="ps-lib-status text-muted">On the shelf</span>;
}

function Stars({ rating }: { rating: number | null }) {
  if (!rating) return null;
  return (
    <span className="text-xs tracking-tight text-gold" aria-label={`${rating} out of 5`}>
      {"★".repeat(rating)}
      <span className="text-border-strong">{"★".repeat(5 - rating)}</span>
    </span>
  );
}

function BookTile({ book, onOpen }: { book: BookRow; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="ps-lib-tile" aria-label={`Open ${book.title}`}>
      <div className="ps-lib-tile-cover">
        <BookCover book={book} compact hiRes />
        {book.rating === 5 && (
          <span className="ps-lib-fav" aria-hidden="true">
            ★
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-3 text-left">
        <span className="line-clamp-2 font-semibold leading-snug text-text">{book.title}</span>
        <span className="truncate text-sm text-muted">{book.author ?? " "}</span>
        <span className="mt-auto pt-2">
          <StatusLine book={book} />
        </span>
      </div>
    </button>
  );
}

function BookGrid({ books, onOpen }: { books: BookRow[]; onOpen: (id: string) => void }) {
  return (
    <div className="ps-lib-grid">
      {books.map((b) => (
        <BookTile key={b.id} book={b} onOpen={() => onOpen(b.id)} />
      ))}
    </div>
  );
}

function BookList({ books, onOpen }: { books: BookRow[]; onOpen: (id: string) => void }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-panel">
      {books.map((b) => (
        <button key={b.id} type="button" onClick={() => onOpen(b.id)} className="ps-lib-row">
          <span className="w-11 shrink-0">
            <BookCover book={b} compact />
          </span>
          <span className="flex min-w-0 flex-1 flex-col text-left">
            <span className="truncate font-semibold text-text">{b.title}</span>
            <span className="truncate text-sm text-muted">
              {b.author ?? "Unknown author"}
              {b.genre ? ` · ${b.genre}` : ""}
            </span>
          </span>
          <span className="hidden w-40 shrink-0 sm:block">
            <StatusLine book={b} />
          </span>
          <span className="hidden w-20 shrink-0 text-right md:block">
            <Stars rating={b.rating} />
          </span>
        </button>
      ))}
    </div>
  );
}

/* ──────────────────────── collections and authors ─────────────────────── */

function CoverFan({ books }: { books: BookRow[] }) {
  const shown = books.filter((b) => b.cover_url).concat(books.filter((b) => !b.cover_url)).slice(0, 3);
  return (
    <div className="ps-lib-fan" aria-hidden="true">
      {shown.map((b, i) => (
        <span key={b.id} className="ps-lib-fan-book" style={{ "--i": i } as React.CSSProperties}>
          <BookCover book={b} compact />
        </span>
      ))}
    </div>
  );
}

function CollectionsView({ books, onPick }: { books: BookRow[]; onPick: (name: string) => void }) {
  const list = useMemo(() => buildCollections(books), [books]);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        Each collection is a genre. Set a book&apos;s genre (open it, then Edit) to move it into a collection.
      </p>
      <div className="ps-lib-folders">
        {list.map((c) => (
          <button key={c.name} type="button" onClick={() => onPick(c.name)} className="ps-lib-folder">
            <CoverFan books={c.books} />
            <span className="mt-3 flex items-center gap-2 text-left">
              <Icon name="folder" className="h-5 w-5 shrink-0 text-gold" />
              <span className="truncate font-serif text-lg font-semibold text-text">{c.name}</span>
            </span>
            <span className="text-left text-sm text-muted">
              {c.books.length} book{c.books.length === 1 ? "" : "s"}
              {c.finished ? ` · ${c.finished} completed` : ""}
              {c.reading ? ` · ${c.reading} reading` : ""}
            </span>
            <span className="ps-lib-progress mt-2 w-full" title="Completed in this collection">
              <span style={{ width: `${(c.finished / c.books.length) * 100}%` }} />
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function AuthorsView({ books, onPick }: { books: BookRow[]; onPick: (name: string) => void }) {
  const list = useMemo(() => authorShelves(books), [books]);
  if (!list.length) return <EmptyState>No authors yet. Add an author to a book and they show up here.</EmptyState>;
  return (
    <div className="ps-lib-authors">
      {list.map((a) => (
        <button key={a.name} type="button" onClick={() => onPick(a.name)} className="ps-lib-author">
          <span className="ps-lib-avatar">{initials(a.name)}</span>
          <span className="flex min-w-0 flex-1 flex-col text-left">
            <span className="truncate font-semibold text-text">{a.name}</span>
            <span className="text-sm text-muted">
              {a.books.length} book{a.books.length === 1 ? "" : "s"}
              {a.finished ? ` · ${a.finished} read` : ""}
            </span>
            {a.avgRating != null && <Stars rating={Math.round(a.avgRating)} />}
          </span>
          <span className="flex shrink-0 -space-x-3">
            {a.books.slice(0, 3).map((b) => (
              <span key={b.id} className="w-8">
                <BookCover book={b} compact />
              </span>
            ))}
          </span>
        </button>
      ))}
    </div>
  );
}

/* ──────────────────────────────── stats ──────────────────────────────── */

function StatsView({ books }: { books: BookRow[] }) {
  const year = new Date().getFullYear();
  const finished = books.filter((b) => b.status === "finished");
  const pagesRead = finished.reduce((s, b) => s + (b.total_pages ?? 0), 0);
  const rated = books.filter((b) => b.rating);
  const avg = rated.length ? rated.reduce((s, b) => s + (b.rating ?? 0), 0) / rated.length : null;
  const thisYear = finished.filter((b) => readYear(b.finished_at) === year).length;
  const cols = buildCollections(books);
  const maxCol = Math.max(1, ...cols.map((c) => c.books.length));
  const ratingCounts = [5, 4, 3, 2, 1].map((r) => ({ r, n: books.filter((b) => b.rating === r).length }));
  const maxRating = Math.max(1, ...ratingCounts.map((x) => x.n));
  const reading = books.filter((b) => b.status === "reading");

  const tiles: Array<[string, string]> = [
    [`Completed in ${year}`, String(thisYear)],
    ["Completed overall", String(finished.length)],
    ["Pages read", pagesRead ? pagesRead.toLocaleString("en-IN") : "—"],
    ["Average rating", avg ? `${avg.toFixed(1)} ★` : "—"],
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {tiles.map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-border bg-panel px-4 py-3">
            <p className="text-[11px] uppercase tracking-wider text-muted">{label}</p>
            <p className="mt-0.5 font-serif text-2xl font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <YearStrip books={books} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border border-border bg-panel p-4">
          <h3 className="mb-3 font-serif text-lg font-semibold">By collection</h3>
          <div className="flex flex-col gap-2">
            {cols.map((c) => (
              <div key={c.name} className="flex items-center gap-2 text-sm">
                <span className="w-28 shrink-0 truncate text-muted">{c.name}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-chip-neutral">
                  <span className="block h-full rounded-full bg-gold" style={{ width: `${(c.books.length / maxCol) * 100}%` }} />
                </span>
                <span className="w-6 shrink-0 text-right text-muted">{c.books.length}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="rounded-2xl border border-border bg-panel p-4">
          <h3 className="mb-3 font-serif text-lg font-semibold">Ratings</h3>
          <div className="flex flex-col gap-2">
            {ratingCounts.map(({ r, n }) => (
              <div key={r} className="flex items-center gap-2 text-sm">
                <span className="w-16 shrink-0 text-gold">{"★".repeat(r)}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-chip-neutral">
                  <span className="block h-full rounded-full bg-gold" style={{ width: `${(n / maxRating) * 100}%` }} />
                </span>
                <span className="w-6 shrink-0 text-right text-muted">{n}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="rounded-2xl border border-border bg-panel p-4">
          <h3 className="mb-3 font-serif text-lg font-semibold">On the nightstand</h3>
          {reading.length ? (
            <div className="flex flex-col gap-3">
              {reading.map((b) => {
                const pct = readingProgress(b);
                return (
                  <div key={b.id} className="flex items-center gap-3">
                    <span className="w-9 shrink-0">
                      <BookCover book={b} compact />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="truncate text-sm font-medium">{b.title}</span>
                      {pct != null ? (
                        <span className="flex items-center gap-2">
                          <span className="ps-lib-progress">
                            <span style={{ width: `${pct}%` }} />
                          </span>
                          <span className="text-xs text-muted">{pct}%</span>
                        </span>
                      ) : (
                        <span className="text-xs text-muted">Add page numbers to track progress</span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-muted">Nothing on the go right now.</p>
          )}
        </section>
      </div>
    </div>
  );
}

/* ──────────────────────────────── quote ──────────────────────────────── */

function QuoteCard({ books, notes }: { books: BookRow[]; notes: PersonalNoteWithBook[] }) {
  const [seed, setSeed] = useState(0);
  useEffect(() => {
    // One quote a day, picked on the client so the server HTML stays stable.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSeed(Math.floor(Date.now() / 86_400_000));
  }, []);
  const q = pickQuote(books, notes, seed);
  return (
    <figure className="ps-lib-quote">
      <span className="ps-lib-quote-mark" aria-hidden="true">
        &ldquo;
      </span>
      <blockquote className="font-serif text-lg italic leading-snug text-text sm:text-xl">{q.text}</blockquote>
      <figcaption className="mt-1 text-sm text-gold-light">— {q.source}</figcaption>
    </figure>
  );
}

/* ─────────────────────────────── main view ─────────────────────────────── */

const TAB_LIST: Array<{ key: BooksTab; label: string; icon: string }> = [
  { key: "library", label: "Library", icon: "book" },
  { key: "reading", label: "Reading now", icon: "open" },
  { key: "to_read", label: "To read", icon: "bookmark" },
  { key: "finished", label: "Completed", icon: "check" },
  { key: "favourites", label: "Favourites", icon: "star" },
  { key: "collections", label: "Collections", icon: "layers" },
  { key: "authors", label: "Authors", icon: "user" },
  { key: "notes", label: "Notes", icon: "note" },
  { key: "stats", label: "Stats", icon: "chart" },
];
const TAB_KEYS = TAB_LIST.map((t) => t.key);
const LAYOUTS = ["grid", "list", "shelves"] as const;
const SORTS = Object.keys(SORT_LABELS) as BookSort[];

export function BooksLibrary({
  books,
  notes,
  strategyTagNames,
  genreOptions,
}: {
  books: BookRow[];
  notes: PersonalNoteWithBook[];
  strategyTagNames: string[];
  genreOptions: string[];
}) {
  const [tab, setTabStored] = useStored<BooksTab>(TAB_KEY, "library", TAB_KEYS);
  const [layout, setLayout] = useStored<LayoutMode>(LAYOUT_KEY, "grid", LAYOUTS);
  const [sort, setSort] = useStored<BookSort>(SORT_KEY, "recent", SORTS);
  const [query, setQuery] = useState("");
  const [collection, setCollection] = useState<string | null>(null);
  const [author, setAuthor] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const railRef = useRef<HTMLDivElement>(null);

  const counts = libraryCounts(books);
  const tabCount: Partial<Record<BooksTab, number>> = {
    library: counts.total,
    reading: counts.reading,
    to_read: counts.toRead,
    finished: counts.finished,
    favourites: counts.favourites,
    collections: counts.collections,
    notes: notes.length,
  };

  function setTab(t: BooksTab) {
    setTabStored(t);
    setCollection(null);
    setAuthor(null);
    requestAnimationFrame(() =>
      railRef.current?.querySelector(`[data-tab="${t}"]`)?.scrollIntoView({ block: "nearest", inline: "center" }),
    );
  }

  const notesText = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const n of notes) if (n.book_id) map.set(n.book_id, [...(map.get(n.book_id) ?? []), n.insight]);
    return map;
  }, [notes]);

  const searching = query.trim().length > 0 && tab !== "notes";

  // Which books the grid/list shows for the current tab, filter and search.
  const shown = useMemo(() => {
    let list = books;
    if (searching) list = books.filter((b) => matchesBook(b, query, notesText.get(b.id)));
    else if (tab === "reading") list = books.filter((b) => b.status === "reading");
    else if (tab === "to_read") list = books.filter((b) => b.status === "want_to_read");
    else if (tab === "finished") list = books.filter((b) => b.status === "finished");
    else if (tab === "favourites") list = books.filter((b) => b.rating === 5);
    else if (tab === "collections" && collection)
      list = buildCollections(books).find((c) => c.name === collection)?.books ?? [];
    else if (tab === "authors" && author) list = books.filter((b) => b.author?.trim() === author);
    return sortBooks(list, tab === "finished" && !searching && sort === "recent" ? "read" : sort);
  }, [books, tab, searching, query, notesText, collection, author, sort]);

  const openBook = books.find((b) => b.id === openId) ?? null;

  const showsBooks =
    searching ||
    ["library", "reading", "to_read", "finished", "favourites"].includes(tab) ||
    (tab === "collections" && collection) ||
    (tab === "authors" && author);

  const heading = searching
    ? `Results for “${query.trim()}”`
    : tab === "collections" && collection
      ? collection
      : tab === "authors" && author
        ? author
        : (TAB_LIST.find((t) => t.key === tab)?.label ?? "Library");

  // Completed books, newest year first, with a heading per year (keeps the by-year view).
  const byYear = useMemo(() => {
    if (tab !== "finished" || searching || sort !== "recent" && sort !== "read") return null;
    const groups: Array<{ label: string; books: BookRow[] }> = [];
    for (const b of shown) {
      const y = readYear(b.finished_at);
      const label = y ? String(y) : "Year not set";
      const last = groups[groups.length - 1];
      if (last?.label === label) last.books.push(b);
      else groups.push({ label, books: [b] });
    }
    return groups;
  }, [tab, searching, sort, shown]);

  const emptyText: Record<string, string> = {
    reading: "Nothing on the go. Open a book and set it to Reading.",
    to_read: "Your to-read pile is empty. Add a book with status Want to read.",
    finished: "No completed books yet.",
    favourites: "Give a book 5 stars and it lands here.",
  };

  return (
    <div className="flex flex-col gap-4">
      <LibraryHero
        books={books}
        query={query}
        onQuery={setQuery}
        actions={
          <>
            <AddBookModal genreOptions={genreOptions} />
            <AddNoteModal books={books} strategyTagNames={strategyTagNames} />
          </>
        }
      />

      <StatCards books={books} onPick={setTab} />

      <div className="ps-lib-toolbar">
        <div ref={railRef} className="ps-lib-tabs" role="tablist" aria-label="Library sections">
          {TAB_LIST.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              data-tab={t.key}
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className="ps-lib-tab"
            >
              <Icon name={t.icon} className="h-4 w-4" />
              {t.label}
              {tabCount[t.key] != null && tabCount[t.key]! > 0 && <span className="ps-lib-tab-count">{tabCount[t.key]}</span>}
            </button>
          ))}
        </div>
      </div>

      {tab === "notes" ? (
        <PersonalSpaceView books={books} notes={notes} strategyTagNames={strategyTagNames} />
      ) : books.length === 0 ? (
        <EmptyState>Your library is empty. Press + Add book and it takes its place on the shelf.</EmptyState>
      ) : showsBooks ? (
        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              {((tab === "collections" && collection) || (tab === "authors" && author)) && !searching && (
                <button
                  type="button"
                  onClick={() => (tab === "collections" ? setCollection(null) : setAuthor(null))}
                  aria-label="Back"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-border-strong text-muted hover:text-text"
                >
                  <Icon name="back" className="h-4 w-4" />
                </button>
              )}
              <h3 className="truncate font-serif text-2xl font-semibold sm:text-3xl">{heading}</h3>
              <span className="shrink-0 rounded-full bg-chip-neutral px-2.5 py-0.5 text-sm text-muted">{shown.length}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center rounded-full border border-border-strong bg-panel p-1" role="group" aria-label="Layout">
                {(
                  [
                    ["grid", "grid", "Grid"],
                    ["list", "list", "List"],
                    ["shelves", "shelf", "Shelves"],
                  ] as Array<[LayoutMode, string, string]>
                ).map(([key, icon, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setLayout(key)}
                    aria-pressed={layout === key}
                    title={label}
                    className={`flex h-8 items-center gap-1.5 rounded-full px-2.5 text-sm transition-colors ${
                      layout === key ? "bg-gold text-bg" : "text-muted hover:text-text"
                    }`}
                  >
                    <Icon name={icon} className="h-4 w-4" />
                    <span className="hidden md:inline">{label}</span>
                  </button>
                ))}
              </div>
              {layout !== "shelves" && (
                <label className="ps-lib-select">
                  <span className="sr-only">Sort</span>
                  <select value={sort} onChange={(e) => setSort(e.target.value as BookSort)}>
                    {SORTS.map((s) => (
                      <option key={s} value={s}>
                        Sort: {SORT_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </div>

          {tab === "library" && !searching && <FindCovers books={books} />}
          {tab === "finished" && !searching && layout !== "shelves" && <YearStrip books={books} />}

          {shown.length === 0 ? (
            <EmptyState>{searching ? `No books match “${query.trim()}”.` : (emptyText[tab] ?? "No books here yet.")}</EmptyState>
          ) : layout === "shelves" ? (
            <LibraryView books={shown} query="" selectedId={openId} onOpen={setOpenId} />
          ) : byYear ? (
            <div className="flex flex-col gap-6">
              {byYear.map((g) => (
                <div key={g.label} className="flex flex-col gap-3">
                  <h4 className="ps-lib-year">
                    <span>{g.label}</span>
                    <span className="text-sm font-normal text-muted">
                      {g.books.length} book{g.books.length === 1 ? "" : "s"}
                    </span>
                  </h4>
                  {layout === "list" ? (
                    <BookList books={g.books} onOpen={setOpenId} />
                  ) : (
                    <BookGrid books={g.books} onOpen={setOpenId} />
                  )}
                </div>
              ))}
            </div>
          ) : layout === "list" ? (
            <BookList books={shown} onOpen={setOpenId} />
          ) : (
            <BookGrid books={shown} onOpen={setOpenId} />
          )}

          {tab === "library" && !searching && <QuoteCard books={books} notes={notes} />}
        </section>
      ) : tab === "collections" ? (
        <CollectionsView books={books} onPick={setCollection} />
      ) : tab === "authors" ? (
        <AuthorsView books={books} onPick={setAuthor} />
      ) : (
        <StatsView books={books} />
      )}

      {openBook && (
        <FormSheet
          title={<span className="text-sm font-medium text-muted">From my library</span>}
          label={openBook.title}
          onClose={() => setOpenId(null)}
          widthClass="sm:max-w-3xl"
        >
          <BookDetail
            book={openBook}
            notes={notes.filter((n) => n.book_id === openBook.id)}
            strategyTagNames={strategyTagNames}
          />
        </FormSheet>
      )}
    </div>
  );
}
