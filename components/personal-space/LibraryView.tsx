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
import { findCovers, largeCoverUrl } from "@/lib/personal-space/covers";
import { CoverPicker } from "./CoverPicker";
import { STATUS_LABELS } from "./AddBookModal";
import { BookCard } from "./PersonalSpaceView";

const GROUPING_KEY = "mj.personalSpace.libraryGrouping";
const DISPLAY_KEY = "mj.personalSpace.libraryDisplay";
/** covers = new walnut case with face-out covers; spines = spines on the new case; classic = the original shelves. */
type ShelfDisplay = "covers" | "spines" | "classic";
const SHELF_PADDING = 28 + 32; // shelf inner padding + two bookends
const COVERS_PADDING = 36 + 6; // face-out shelf padding + the last book's page edge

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
          className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[11px]"
          style={{ color: s.ink }}
        >
          ★
        </span>
      )}
    </button>
  );
}

/** A generated cloth cover, drawn when a book has no real cover image (or it fails to load). */
function ClothCover({ book, compact }: { book: BookRow; compact?: boolean }) {
  const s = spineStyle(book);
  return (
    <div className="ps-cloth-cover" style={{ background: s.color, color: s.ink }}>
      <div className="absolute rounded-sm border" style={{ inset: compact ? 5 : 12, borderColor: `${s.ink}66` }} />
      {!compact && <div className="absolute inset-[18px] rounded-sm border" style={{ borderColor: `${s.ink}33` }} />}
      <div
        className={`relative flex h-full flex-col items-center justify-center text-center ${
          compact ? "gap-1 px-2" : "gap-3 px-6"
        }`}
      >
        <span className={`${compact ? "text-[7px]" : "text-xs"} tracking-[0.3em] opacity-70`}>✦ ✦ ✦</span>
        <span
          className={`font-serif font-semibold leading-tight ${compact ? "line-clamp-4 text-[11px]" : "text-2xl"}`}
        >
          {book.title}
        </span>
        {book.author && (
          <span
            className={`${compact ? "line-clamp-1 text-[7px]" : "text-xs"} uppercase tracking-[0.18em] opacity-80`}
          >
            {book.author}
          </span>
        )}
      </div>
    </div>
  );
}

/** The real cover when the book has one, else a generated cloth cover. */
export function BookCover({
  book,
  className = "",
  compact = false,
  hiRes = false,
}: {
  book: BookRow;
  className?: string;
  compact?: boolean;
  /** Small cloth lettering but the large cover image (library grid tiles). */
  hiRes?: boolean;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const url = book.cover_url && failed !== book.cover_url ? book.cover_url : null;
  return (
    <div className={`ps-book-cover ${className}`}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={compact && !hiRes ? url : largeCoverUrl(url)}
          alt={`Cover of ${book.title}`}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth < 10) setFailed(url);
          }}
          onError={() => setFailed(url)}
        />
      ) : (
        <ClothCover book={book} compact={compact} />
      )}
    </div>
  );
}

/** A book standing face-out on the shelf, like a bookshop display. */
function FaceOutBook({
  book,
  width,
  active,
  dimmed,
  onOpen,
}: {
  book: BookRow;
  width: number;
  active: boolean;
  dimmed: boolean;
  onOpen: () => void;
}) {
  const reading = book.status === "reading";
  const pct =
    reading && book.total_pages && book.current_page != null
      ? Math.min(100, Math.round((book.current_page / book.total_pages) * 100))
      : null;
  return (
    <button
      type="button"
      onClick={onOpen}
      data-active={active}
      title={`${book.title}${book.author ? ` - ${book.author}` : ""}`}
      aria-label={`${book.title}${book.author ? ` by ${book.author}` : ""}`}
      className="ps-faceout"
      style={{ width, opacity: dimmed ? 0.25 : 1 }}
    >
      <BookCover book={book} compact className="ps-faceout-cover" />
      {reading && <span aria-hidden="true" className="ps-faceout-ribbon" />}
      {book.rating === 5 && (
        <span aria-hidden="true" className="ps-faceout-star">
          ★
        </span>
      )}
      {pct != null && (
        <span aria-hidden="true" className="ps-faceout-progress">
          <span style={{ width: `${pct}%` }} />
        </span>
      )}
    </button>
  );
}

/** Compartments per row of the bookcase, by available width. */
function columnsFor(width: number, display: ShelfDisplay): number {
  // Face-out covers take more room than spines, so the case gets fewer, wider compartments.
  if (display === "covers") return width >= 1500 ? 3 : width >= 640 ? 2 : 1;
  if (width >= (display === "classic" ? 1100 : 1040)) return 3;
  if (width >= 680) return 2;
  return 1;
}

function Shelves({
  books,
  grouping,
  display,
  query,
  selectedId,
  onOpen,
}: {
  books: BookRow[];
  grouping: ShelfGrouping;
  display: ShelfDisplay;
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
  const cols = Math.min(columnsFor(width, display), Math.max(1, shelves.length));
  const gap = 14;
  const inner = display === "classic" ? width - 36 : width;
  const compartmentWidth = cols ? (inner - gap * (cols - 1)) / cols : inner;
  const rowWidth = Math.max(140, compartmentWidth - (display === "covers" ? COVERS_PADDING : SHELF_PADDING));
  const coverWidth = width < 520 ? 72 : 92;
  const packed = shelves.map((shelf) => ({
    shelf,
    rows:
      display === "covers"
        ? packShelves(shelf.books, () => coverWidth + 4, rowWidth, 14)
        : packShelves(shelf.books, (b) => spineStyle(b).width, rowWidth),
  }));
  const caseRows: Array<typeof packed> = [];
  for (let i = 0; i < packed.length; i += cols) caseRows.push(packed.slice(i, i + cols));

  return (
    <div ref={ref} className="ps-bookcase" data-display={display}>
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
                        {row.length > 0 && display !== "covers" && <span className="ps-bookend" aria-hidden="true" />}
                        {row.map((b) =>
                          display === "covers" ? (
                            <FaceOutBook
                              key={b.id}
                              book={b}
                              width={coverWidth}
                              active={b.id === selectedId}
                              dimmed={!matches(b)}
                              onOpen={() => onOpen(b.id)}
                            />
                          ) : (
                            <Spine
                              key={b.id}
                              book={b}
                              active={b.id === selectedId}
                              dimmed={!matches(b)}
                              onOpen={() => onOpen(b.id)}
                            />
                          ),
                        )}
                        {row.length > 0 && display !== "covers" && (
                          <span className="ps-bookend ml-1" aria-hidden="true" />
                        )}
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

export function BookDetail({
  book,
  notes,
  strategyTagNames,
  onClose,
}: {
  book: BookRow;
  notes: PersonalNoteWithBook[];
  strategyTagNames: string[];
  /** Shown as "Put back" when given; left out inside the detail sheet, which has its own close button. */
  onClose?: () => void;
}) {
  const pct =
    book.total_pages && book.current_page != null
      ? Math.min(100, Math.round((book.current_page / book.total_pages) * 100))
      : null;
  return (
    <section
      className={`mj-fade-in grid grid-cols-1 gap-5 md:grid-cols-[200px_1fr] ${
        onClose ? "rounded-2xl border border-border bg-panel p-5" : "pb-5"
      }`}
    >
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
          {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Put the book back"
            className="rounded-full border border-border-strong px-2.5 py-1 text-xs text-muted hover:text-text"
          >
            ✕ Put back
          </button>
          )}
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
        <div className="flex flex-wrap items-center gap-2">
          <ReadDateEditor key={book.id} book={book} />
          <CoverEditor key={`cover-${book.id}`} book={book} />
        </div>
        <BookCard book={book} notes={notes} strategyTagNames={strategyTagNames} />
      </div>
    </section>
  );
}

/**
 * The "Shelves" view of the Books library: books stand on wooden shelves,
 * grouped like a real library case (covers face-out, spines, or the original
 * classic shelves). Opening a book is handled by the parent (detail sheet).
 */
export function LibraryView({
  books,
  query,
  selectedId,
  onOpen,
}: {
  books: BookRow[];
  query: string;
  selectedId: string | null;
  onOpen: (id: string) => void;
}) {
  const [grouping, setGrouping] = useState<ShelfGrouping>("status");
  const [display, setDisplay] = useState<ShelfDisplay>("covers");

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(GROUPING_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (stored === "status" || stored === "year" || stored === "genre" || stored === "author") setGrouping(stored);
      const shown = window.localStorage.getItem(DISPLAY_KEY);
      if (shown === "covers" || shown === "spines" || shown === "classic") setDisplay(shown);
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

  function chooseDisplay(next: ShelfDisplay) {
    setDisplay(next);
    try {
      window.localStorage.setItem(DISPLAY_KEY, next);
    } catch {
      // ignore
    }
  }

  if (books.length === 0) {
    return <EmptyState>Nothing on these shelves yet.</EmptyState>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="ps-scroll-row flex items-center gap-1 rounded-full border border-border-strong bg-panel p-1 text-sm">
          <span className="shrink-0 px-2 text-xs text-muted">Arrange by</span>
          {(
            [
              ["status", "Reading status"],
              ["year", "Year read"],
              ["genre", "Collection"],
              ["author", "Author"],
            ] as Array<[ShelfGrouping, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => chooseGrouping(key)}
              className={`shrink-0 rounded-full px-3 py-1 font-medium transition-colors ${
                grouping === key ? "bg-gold text-bg" : "text-muted hover:text-text"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1 rounded-full border border-border-strong bg-panel p-1 text-sm">
          {(
            [
              ["covers", "Covers"],
              ["spines", "Spines"],
              ["classic", "Classic"],
            ] as Array<[ShelfDisplay, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => chooseDisplay(key)}
              className={`rounded-full px-3 py-1 font-medium transition-colors ${
                display === key ? "bg-gold text-bg" : "text-muted hover:text-text"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {grouping === "year" && <YearStrip books={books} />}

      <Shelves books={books} grouping={grouping} display={display} query={query} selectedId={selectedId} onOpen={onOpen} />
      <p className="-mt-1 text-center text-xs text-muted">
        Tap a book to take it off the shelf. A red ribbon marks what you&apos;re reading now.
      </p>
    </div>
  );
}

/** Books finished per year as a small bar chart; the busiest year is gold. */
export function YearStrip({ books }: { books: BookRow[] }) {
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
            <span className="text-[11px] text-muted">{year}</span>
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

/** "Find covers": looks up a real cover for every book that has none yet and saves the best match. */
const COVERS_SKIPPED_KEY = "mj.personalSpace.coversSkipped";

function readSkipped(): Set<string> {
  try {
    return new Set(JSON.parse(window.localStorage.getItem(COVERS_SKIPPED_KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}

export function FindCovers({ books }: { books: BookRow[] }) {
  const router = useRouter();
  // Books already searched with no luck, or waved away with "Not now", don't keep the banner up.
  const [skipped, setSkipped] = useState<Set<string> | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSkipped(readSkipped());
  }, []);
  const missing = skipped ? books.filter((b) => !b.cover_url && !skipped.has(b.id)) : [];
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState<{ found: number; tried: number } | null>(null);
  const [progress, setProgress] = useState(0);

  if (!missing.length && !done) return null;

  function skip(ids: string[]) {
    const next = new Set([...(skipped ?? []), ...ids]);
    setSkipped(next);
    try {
      window.localStorage.setItem(COVERS_SKIPPED_KEY, JSON.stringify([...next]));
    } catch {
      // ignore
    }
  }

  async function run() {
    setRunning(true);
    setDone(null);
    let found = 0;
    const notFound: string[] = [];
    for (let i = 0; i < missing.length; i++) {
      setProgress(i);
      const b = missing[i];
      const [best] = await findCovers(b.title, b.author, { limit: 1 });
      if (best) {
        const res = await fetch(`/api/books/${b.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cover_url: best.url }),
        });
        if (res.ok) found++;
      } else {
        notFound.push(b.id);
      }
    }
    skip(notFound);
    setRunning(false);
    setDone({ found, tried: missing.length });
    router.refresh();
  }

  return (
    <div className="ps-find-covers">
      <span className="text-lg" aria-hidden="true">
        ✨
      </span>
      <p className="min-w-0 flex-1 text-sm">
        {running ? (
          <>
            Finding covers… <b className="text-gold-light">{progress + 1}</b> of {missing.length}
          </>
        ) : done ? (
          <>
            Found <b className="text-gold-light">{done.found}</b> of {done.tried} covers.
            {done.found < done.tried && " The rest keep a cloth cover; open a book to paste its cover."}
          </>
        ) : (
          <>
            <b className="text-text">{missing.length}</b> book{missing.length === 1 ? "" : "s"} still have a plain cloth
            cover. Find the original covers?
          </>
        )}
      </p>
      {!done && !running && (
        <button
          type="button"
          onClick={() => skip(missing.map((b) => b.id))}
          className="text-sm text-muted hover:text-text"
        >
          Not now
        </button>
      )}
      {!done && (
        <button
          type="button"
          onClick={run}
          disabled={running}
          className="rounded-full bg-gold px-4 py-1.5 text-sm font-semibold text-bg disabled:opacity-60"
        >
          {running ? "Searching…" : "Find covers"}
        </button>
      )}
      {done && (
        <button
          type="button"
          onClick={() => setDone(null)}
          aria-label="Close"
          className="text-sm text-muted hover:text-text"
        >
          ✕
        </button>
      )}
    </div>
  );
}

/** "Change cover" under the open book: pick another found cover, paste a link, or go back to cloth. */
function CoverEditor({ book }: { book: BookRow }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState<string | null>(book.cover_url);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/books/${book.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cover_url: value }),
      });
      if (!res.ok) throw new Error("Couldn't save the cover.");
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
      <button
        type="button"
        onClick={() => {
          setValue(book.cover_url);
          setEditing(true);
        }}
        className="rounded-full border border-border-strong px-3 py-1 text-xs text-muted hover:text-text"
      >
        🖼 {book.cover_url ? "Change cover" : "Add cover"}
      </button>
    );
  }
  return (
    <div className="mj-fade-in flex flex-col gap-2 rounded-xl border border-gold-border bg-gold-wash p-2.5 w-full">
      <CoverPicker title={book.title} author={book.author ?? ""} value={value} onChange={setValue} autoPick={false} />
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={saving}
          onClick={save}
          className="rounded-full bg-gold px-4 py-1.5 text-sm font-semibold text-bg disabled:opacity-60"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={() => setEditing(false)} className="text-sm text-muted hover:text-text">
          Cancel
        </button>
        {error && <span className="text-sm text-neg">{error}</span>}
      </div>
    </div>
  );
}
