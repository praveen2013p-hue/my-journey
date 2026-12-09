"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { BookRow } from "@/lib/db/schema-types";
import type { PersonalNoteWithBook } from "@/lib/personal-space-data";
import { useRouter } from "next/navigation";
import {
  booksPerYear,
  groupShelves,
  packShelves,
  spineStyle,
  type ShelfGrouping,
  type SpineStyle,
} from "@/lib/personal-space/library";
import { readDateLabel, readYear } from "@/lib/personal-space/read-date";
import { ReadDatePicker, readDateIso, readDateValueFrom, type ReadDateValue } from "./ReadDatePicker";
import { EmptyState } from "@/components/EmptyState";
import { STATUS_LABELS } from "./AddBookModal";
import { BookCard } from "./PersonalSpaceView";

const GROUPING_KEY = "mj.personalSpace.libraryGrouping";
const SHELF_PADDING = 28 + 32; // shelf inner padding + two bookends

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

function SpineBands({ style }: { style: SpineStyle }) {
  if (style.band === "none") return null;
  const color = style.ink;
  if (style.band === "block") {
    return (
      <>
        <span className="ps-spine-band" style={{ top: 12, height: 14, background: color, opacity: 0.22 }} />
        <span className="ps-spine-band" style={{ bottom: 12, height: 14, background: color, opacity: 0.22 }} />
      </>
    );
  }
  const pairs = style.band === "double" ? [10, 16] : [12];
  return (
    <>
      {pairs.map((p) => (
        <span key={`t${p}`} className="ps-spine-band" style={{ top: p, height: 1.5, background: color }} />
      ))}
      {pairs.map((p) => (
        <span key={`b${p}`} className="ps-spine-band" style={{ bottom: p, height: 1.5, background: color }} />
      ))}
    </>
  );
}

function Spine({
  book,
  active,
  dimmed,
  onOpen,
}: {
  book: BookRow;
  active: boolean;
  dimmed: boolean;
  onOpen: () => void;
}) {
  const s = spineStyle(book);
  const reading = book.status === "reading";
  return (
    <button
      type="button"
      onClick={onOpen}
      data-active={active}
      title={`${book.title}${book.author ? ` - ${book.author}` : ""}`}
      aria-label={`${book.title}${book.author ? ` by ${book.author}` : ""}`}
      className="ps-spine"
      style={{
        width: s.width,
        height: s.height,
        background: s.color,
        color: s.ink,
        transform: s.tilt ? `rotate(${s.tilt}deg)` : undefined,
        opacity: dimmed ? 0.28 : 1,
      }}
    >
      <SpineBands style={s} />
      <span className="ps-spine-title">{book.title}</span>
      {reading && (
        // a ribbon bookmark peeking out of the top
        <span
          aria-hidden="true"
          className="absolute -top-2 right-1.5 h-4 w-1.5 rounded-b-sm"
          style={{
            background: "#c0392b",
            boxShadow: "0 1px 1px rgba(0,0,0,.5)",
          }}
        />
      )}
      {book.rating === 5 && (
        <span
          aria-hidden="true"
          className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[9px]"
          style={{ color: s.ink }}
        >
          ★
        </span>
      )}
    </button>
  );
}

/** A generated cloth cover - no cover images are fetched from anywhere (book titles stay private). */
export function BookCover({ book, className = "" }: { book: BookRow; className?: string }) {
  const s = spineStyle(book);
  return (
    <div className={`ps-book-cover ${className}`} style={{ background: s.color, color: s.ink }}>
      <div className="absolute inset-3 rounded-sm border" style={{ borderColor: `${s.ink}66` }} />
      <div className="absolute inset-[18px] rounded-sm border" style={{ borderColor: `${s.ink}33` }} />
      <div className="relative flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
        <span className="text-xs tracking-[0.3em] opacity-70">✦ ✦ ✦</span>
        <span className="font-serif text-2xl font-semibold leading-tight">{book.title}</span>
        {book.author && <span className="text-xs uppercase tracking-[0.18em] opacity-80">{book.author}</span>}
      </div>
    </div>
  );
}

/** Compartments per row of the bookcase, by available width. */
function columnsFor(width: number): number {
  if (width >= 1100) return 3;
  if (width >= 680) return 2;
  return 1;
}

function Shelves({
  books,
  grouping,
  query,
  selectedId,
  onOpen,
}: {
  books: BookRow[];
  grouping: ShelfGrouping;
  query: string;
  selectedId: string | null;
  onOpen: (id: string) => void;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const shelves = useMemo(() => groupShelves(books, grouping), [books, grouping]);
  const q = query.trim().toLowerCase();
  const matches = (b: BookRow) =>
    !q || b.title.toLowerCase().includes(q) || (b.author?.toLowerCase().includes(q) ?? false);

  // Like a real library case: labelled compartments side by side, each
  // filled shelf by shelf. Compartments in the same row of the case get
  // the same number of shelves, so a short section shows empty shelves.
  const cols = Math.min(columnsFor(width), Math.max(1, shelves.length));
  const gap = 14;
  const compartmentWidth = cols ? (width - 36 - gap * (cols - 1)) / cols : width;
  const rowWidth = Math.max(140, compartmentWidth - SHELF_PADDING);
  const packed = shelves.map((shelf) => ({
    shelf,
    rows: packShelves(shelf.books, (b) => spineStyle(b).width, rowWidth),
  }));
  const caseRows: Array<typeof packed> = [];
  for (let i = 0; i < packed.length; i += cols) caseRows.push(packed.slice(i, i + cols));

  return (
    <div ref={ref} className="ps-bookcase">
      {width > 0 &&
        caseRows.map((caseRow, ri) => {
          const height = Math.max(...caseRow.map((c) => c.rows.length));
          return (
            <div
              key={ri}
              className="grid"
              style={{
                gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                columnGap: gap,
              }}
            >
              {caseRow.map(({ shelf, rows }) => (
                <div key={shelf.key} className="min-w-0">
                  {Array.from({ length: height }, (_, i) => rows[i] ?? []).map((row, i) => (
                    <div key={i} className="ps-shelf">
                      <div className="ps-shelf-back">
                        {row.length > 0 && <span className="ps-bookend" aria-hidden="true" />}
                        {row.map((b) => (
                          <Spine
                            key={b.id}
                            book={b}
                            active={b.id === selectedId}
                            dimmed={!matches(b)}
                            onOpen={() => onOpen(b.id)}
                          />
                        ))}
                        {row.length > 0 && <span className="ps-bookend ml-1" aria-hidden="true" />}
                      </div>
                      <div className="ps-shelf-board">
                        {i === height - 1 && (
                          <span className="ps-shelf-plate">
                            {shelf.label} · {shelf.books.length}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          );
        })}
    </div>
  );
}

function LibraryStats({ books }: { books: BookRow[] }) {
  const year = new Date().getFullYear();
  const finished = books.filter((b) => b.status === "finished");
  const finishedThisYear = finished.filter((b) => readYear(b.finished_at) === year);
  const pagesRead = finished.reduce((s, b) => s + (b.total_pages ?? 0), 0);
  const rated = books.filter((b) => b.rating);
  const avgRating = rated.length ? rated.reduce((s, b) => s + (b.rating ?? 0), 0) / rated.length : null;

  const tiles: Array<[string, string]> = [
    ["Volumes", String(books.length)],
    ["Reading now", String(books.filter((b) => b.status === "reading").length)],
    [`Finished in ${year}`, String(finishedThisYear.length)],
    ["Pages read", pagesRead ? pagesRead.toLocaleString("en-IN") : "—"],
    ["Avg rating", avgRating ? `${avgRating.toFixed(1)} ★` : "—"],
  ];
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
      {tiles.map(([label, value]) => (
        <div key={label} className="rounded-xl border border-border bg-panel px-4 py-3">
          <p className="text-[11px] uppercase tracking-wider text-muted">{label}</p>
          <p className="mt-0.5 font-serif text-2xl font-semibold">{value}</p>
        </div>
      ))}
    </div>
  );
}

function BookDetail({
  book,
  notes,
  strategyTagNames,
  onClose,
}: {
  book: BookRow;
  notes: PersonalNoteWithBook[];
  strategyTagNames: string[];
  onClose: () => void;
}) {
  const pct =
    book.total_pages && book.current_page != null
      ? Math.min(100, Math.round((book.current_page / book.total_pages) * 100))
      : null;
  return (
    <section className="mj-fade-in grid grid-cols-1 gap-5 rounded-2xl border border-border bg-panel p-5 md:grid-cols-[200px_1fr]">
      <div className="mx-auto w-40 md:w-full">
        <BookCover book={book} />
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wider text-gold-light">
              {book.status ? STATUS_LABELS[book.status] : "On the shelf"}
              {book.genre ? ` · ${book.genre}` : ""}
            </p>
            <h3 className="font-serif text-3xl font-semibold leading-tight">{book.title}</h3>
            {book.author && <p className="text-sm text-muted">by {book.author}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Put the book back"
            className="rounded-full border border-border-strong px-2.5 py-1 text-xs text-muted hover:text-text"
          >
            ✕ Put back
          </button>
        </div>
        {pct != null && book.status === "reading" && (
          <div>
            <div className="h-2 overflow-hidden rounded-full bg-chip-neutral">
              <div
                className="h-full rounded-full bg-gold transition-[width] duration-700"
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-muted">
              Page {book.current_page} of {book.total_pages} · {pct}% read
            </p>
          </div>
        )}
        <ReadDateEditor key={book.id} book={book} />
        <BookCard book={book} notes={notes} strategyTagNames={strategyTagNames} />
      </div>
    </section>
  );
}

/** Books tab's library: books stand as spines on wooden shelves, grouped like a real library case. */
export function LibraryView({
  books,
  notes,
  strategyTagNames,
}: {
  books: BookRow[];
  notes: PersonalNoteWithBook[];
  strategyTagNames: string[];
}) {
  const [grouping, setGrouping] = useState<ShelfGrouping>("status");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(GROUPING_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (stored === "status" || stored === "year" || stored === "genre" || stored === "author") setGrouping(stored);
    } catch {
      // ignore
    }
  }, []);

  function chooseGrouping(next: ShelfGrouping) {
    setGrouping(next);
    try {
      window.localStorage.setItem(GROUPING_KEY, next);
    } catch {
      // ignore
    }
  }

  function open(id: string) {
    setSelectedId((cur) => (cur === id ? null : id));
    requestAnimationFrame(() =>
      detailRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      }),
    );
  }

  const selected = books.find((b) => b.id === selectedId) ?? null;
  const notesForSelected = selected ? notes.filter((n) => n.book_id === selected.id) : [];

  if (books.length === 0) {
    return <EmptyState>Your library is empty. Add a book and it takes its place on the shelf.</EmptyState>;
  }

  return (
    <div className="flex flex-col gap-4">
      <LibraryStats books={books} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-full border border-border-strong bg-panel p-1 text-sm">
          <span className="px-2 text-xs text-muted">Arrange by</span>
          {(
            [
              ["status", "Reading status"],
              ["year", "Year read"],
              ["genre", "Genre"],
              ["author", "Author"],
            ] as Array<[ShelfGrouping, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => chooseGrouping(key)}
              className={`rounded-full px-3 py-1 font-medium transition-colors ${
                grouping === key ? "bg-gold text-bg" : "text-muted hover:text-text"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a book on the shelves…"
          className="min-h-[38px] w-64 rounded-full border border-border-strong bg-field px-4 text-sm text-text"
        />
      </div>

      {grouping === "year" && <YearStrip books={books} />}

      <Shelves books={books} grouping={grouping} query={query} selectedId={selectedId} onOpen={open} />
      <p className="-mt-1 text-center text-xs text-muted">
        Tap a spine to take the book off the shelf. A red ribbon marks what you&apos;re reading now.
      </p>

      <div ref={detailRef}>
        {selected && (
          <BookDetail
            book={selected}
            notes={notesForSelected}
            strategyTagNames={strategyTagNames}
            onClose={() => setSelectedId(null)}
          />
        )}
      </div>
    </div>
  );
}

/** Books finished per year as a small bar chart; the busiest year is gold. */
function YearStrip({ books }: { books: BookRow[] }) {
  const years = booksPerYear(books);
  const undated = books.filter((b) => b.status === "finished" && readYear(b.finished_at) == null).length;
  if (!years.length) {
    return (
      <p className="rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted">
        No finished books have a year yet. Open a finished book and set &ldquo;When I read it&rdquo;, or add older books
        with + Add book.
      </p>
    );
  }
  const max = Math.max(...years.map((y) => y.count));
  const total = years.reduce((s, y) => s + y.count, 0);
  return (
    <section className="rounded-2xl border border-border bg-panel px-5 py-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-serif text-xl font-semibold">Reading by year</h3>
        <span className="text-xs text-muted">
          {total} books over {years.length} year{years.length === 1 ? "" : "s"}
          {undated ? ` · ${undated} without a year` : ""}
        </span>
      </div>
      <div className="flex h-32 items-end gap-1.5 overflow-x-auto pb-1">
        {years.map(({ year, count }) => (
          <div key={year} className="flex min-w-[34px] flex-1 flex-col items-center gap-1">
            <span className="text-[11px] font-semibold text-text">{count || ""}</span>
            <span
              className="ps-year-bar w-full max-w-[44px] rounded-t-md"
              style={{
                height: `${count ? Math.max(8, (count / max) * 84) : 3}px`,
                background:
                  count === max ? "var(--color-gold)" : count ? "var(--color-gold-border)" : "var(--color-border)",
              }}
              title={`${year}: ${count} book${count === 1 ? "" : "s"}`}
            />
            <span className="text-[10px] text-muted">{year}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/** "When I read it": set or change the read date of any book; setting one marks the book finished. */
function ReadDateEditor({ book }: { book: BookRow }) {
  const router = useRouter();
  const thisYear = new Date().getFullYear();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState<ReadDateValue>(() => readDateValueFrom(book.finished_at, thisYear));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = book.status === "finished" ? readDateLabel(book.finished_at) : null;

  async function save(finished_at: string | null) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/books/${book.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(finished_at ? { finished_at, status: "finished" } : { finished_at: null }),
      });
      if (!res.ok) throw new Error("Couldn't save the date.");
      setEditing(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded-full border border-gold-border bg-gold-wash px-3 py-1 text-gold-light">
          📅 {label ?? (book.status === "finished" ? "Year not set" : "Not finished yet")}
        </span>
        <button
          type="button"
          onClick={() => {
            setValue(readDateValueFrom(book.finished_at, thisYear));
            setEditing(true);
          }}
          className="rounded-full border border-border-strong px-3 py-1 text-xs text-muted hover:text-text"
        >
          {label ? "Change" : book.status === "finished" ? "Set the year" : "I've read it"}
        </button>
      </div>
    );
  }
  return (
    <div className="mj-fade-in rounded-xl border border-gold-border bg-gold-wash p-3">
      <p className="mb-2 text-xs font-medium text-gold-light">When I read it (year is enough for older books)</p>
      <ReadDatePicker value={value} onChange={setValue} thisYear={thisYear} idPrefix={`edit-${book.id}`} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={() => save(readDateIso(value))}
          className="rounded-full bg-gold px-4 py-1.5 text-sm font-semibold text-bg disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        {book.finished_at && (
          <button
            type="button"
            disabled={saving}
            onClick={() => save(null)}
            className="rounded-full px-3 py-1.5 text-sm text-muted hover:text-text"
          >
            Remove date
          </button>
        )}
        <button type="button" onClick={() => setEditing(false)} className="text-sm text-muted hover:text-text">
          Cancel
        </button>
        {error && <span className="text-sm text-neg">{error}</span>}
      </div>
    </div>
  );
}
