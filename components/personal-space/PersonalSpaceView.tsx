"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { readYear } from "@/lib/personal-space/read-date";
import { Chip } from "@/components/Chip";
import { EmptyState } from "@/components/EmptyState";
import type { PersonalNoteWithBook } from "@/lib/personal-space-data";
import type { BookRow, BookStatus } from "@/lib/db/schema-types";
import { AddNoteForm } from "./AddNoteForm";
import { STATUS_LABELS } from "./AddBookModal";
import { undoableDelete } from "@/lib/toast";

type ViewMode = "book" | "tag" | "genre" | "chronological";
const VIEW_STORAGE_KEY = "mj.personalSpace.view";
const UNGENRED = "Ungenred";

function matchesSearch(note: PersonalNoteWithBook, query: string): boolean {
  const q = query.toLowerCase();
  return (
    note.insight.toLowerCase().includes(q) ||
    (note.bookTitle?.toLowerCase().includes(q) ?? false) ||
    (note.bookAuthor?.toLowerCase().includes(q) ?? false) ||
    (note.strategy_tag_name?.toLowerCase().includes(q) ?? false)
  );
}

function EditNoteForm({
  note,
  strategyTagNames,
  onDone,
}: {
  note: PersonalNoteWithBook;
  strategyTagNames: string[];
  onDone: () => void;
}) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const data = new FormData(e.currentTarget);
    const insight = String(data.get("insight") ?? "").trim();
    const pageRef = String(data.get("page_ref") ?? "").trim();
    const strategyTagName = String(data.get("strategy_tag_name") ?? "").trim();

    if (!insight) {
      setError("This can't be empty.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/personal-notes/${note.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ insight, page_ref: pageRef || null, strategy_tag_name: strategyTagName || null }),
      });
      if (!res.ok) throw new Error("Couldn't save changes.");
      router.refresh();
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-2.5 border-b border-border/60 bg-panel-alt p-3 last:border-b-0"
    >
      <textarea
        name="insight"
        required
        rows={3}
        autoFocus
        defaultValue={note.insight}
        className="block w-full rounded-md border border-border-strong bg-field px-2 py-1.5 font-serif text-sm text-text"
      />
      <div className="flex flex-wrap items-end gap-2">
        <input
          type="text"
          name="page_ref"
          placeholder="Page/chapter"
          defaultValue={note.page_ref ?? ""}
          className="min-h-[36px] w-32 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
        />
        <input
          type="text"
          name="strategy_tag_name"
          list="personal-space-edit-tags"
          autoComplete="off"
          placeholder="Tag"
          defaultValue={note.strategy_tag_name ?? ""}
          className="min-h-[36px] w-44 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
        />
        <datalist id="personal-space-edit-tags">
          {strategyTagNames.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <button
          type="submit"
          disabled={submitting}
          className="min-h-[36px] rounded-md border border-gold bg-gold px-2.5 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
        >
          {submitting ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={onDone} className="text-xs text-muted hover:text-text">
          Cancel
        </button>
      </div>
      {error && <span className="text-xs text-neg">{error}</span>}
    </form>
  );
}

function NoteRow({
  note,
  showBook,
  strategyTagNames,
}: {
  note: PersonalNoteWithBook;
  showBook: boolean;
  strategyTagNames: string[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);

  async function handleDelete() {
    if (!(await undoableDelete("Deleting this entry"))) return;
    await fetch(`/api/personal-notes/${note.id}`, { method: "DELETE" });
    router.refresh();
  }

  if (editing) {
    return <EditNoteForm note={note} strategyTagNames={strategyTagNames} onDone={() => setEditing(false)} />;
  }

  return (
    <div className="flex flex-col gap-2 border-b border-border/60 px-4 py-3.5 last:border-b-0">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 flex-1 whitespace-pre-wrap font-serif text-[15px] leading-relaxed text-text">
          {note.insight}
        </p>
        <div className="flex shrink-0 gap-1.5">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium hover:bg-panel"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium text-neg hover:bg-panel"
          >
            Delete
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        {showBook && note.bookTitle && (
          <span>
            {note.bookTitle}
            {note.bookAuthor ? ` · ${note.bookAuthor}` : ""}
          </span>
        )}
        {note.page_ref && <span>{note.page_ref}</span>}
        {note.strategy_tag_name && <Chip variant="gold">{note.strategy_tag_name}</Chip>}
        <span>{new Date(note.created_at).toLocaleDateString()}</span>
      </div>
    </div>
  );
}

/** Clickable 1-5 star rating - PATCHes immediately, no separate save step. */
function StarRating({ bookId, rating }: { bookId: string; rating: number | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function setRating(next: number) {
    setBusy(true);
    try {
      await fetch(`/api/books/${bookId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating: next === rating ? null : next }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-0.5" aria-label={rating ? `${rating} out of 5 stars` : "Not rated"}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={busy}
          onClick={() => setRating(n)}
          aria-label={`Rate ${n} star${n === 1 ? "" : "s"}`}
          className={`text-sm leading-none ${rating && n <= rating ? "text-gold-light" : "text-muted hover:text-gold-light"}`}
        >
          ★
        </button>
      ))}
    </div>
  );
}

function EditBookDetailsForm({ book, onDone }: { book: BookRow; onDone: () => void }) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const data = new FormData(e.currentTarget);
    const genre = String(data.get("genre") ?? "").trim();
    const totalPagesRaw = String(data.get("total_pages") ?? "").trim();
    const currentPageRaw = String(data.get("current_page") ?? "").trim();
    const review = String(data.get("review") ?? "").trim();
    const keyTakeaway = String(data.get("key_takeaway") ?? "").trim();

    setSubmitting(true);
    try {
      const res = await fetch(`/api/books/${book.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          genre: genre || null,
          total_pages: totalPagesRaw ? Number(totalPagesRaw) : null,
          current_page: currentPageRaw ? Number(currentPageRaw) : null,
          review: review || null,
          key_takeaway: keyTakeaway || null,
        }),
      });
      if (!res.ok) throw new Error("Couldn't save changes.");
      router.refresh();
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 border-t border-border bg-panel-alt px-4 py-3.5">
      <div className="grid grid-cols-2 gap-2.5">
        <label className="text-xs text-muted">
          Genre
          <input
            name="genre"
            defaultValue={book.genre ?? ""}
            className="mt-1 block min-h-[36px] w-full rounded-md border border-border-strong bg-field px-2 text-sm text-text"
          />
        </label>
        <div className="grid grid-cols-2 gap-2.5">
          <label className="text-xs text-muted">
            Page
            <input
              name="current_page"
              type="number"
              min="0"
              defaultValue={book.current_page ?? ""}
              className="mt-1 block min-h-[36px] w-full rounded-md border border-border-strong bg-field px-2 text-sm text-text"
            />
          </label>
          <label className="text-xs text-muted">
            Of
            <input
              name="total_pages"
              type="number"
              min="1"
              defaultValue={book.total_pages ?? ""}
              className="mt-1 block min-h-[36px] w-full rounded-md border border-border-strong bg-field px-2 text-sm text-text"
            />
          </label>
        </div>
      </div>
      <label className="text-xs text-muted">
        What I learnt from this book
        <textarea
          name="key_takeaway"
          rows={2}
          defaultValue={book.key_takeaway ?? ""}
          placeholder="The one big thing to remember"
          className="mt-1 block w-full rounded-md border border-border-strong bg-field px-2 py-1.5 font-serif text-sm text-text"
        />
      </label>
      <label className="text-xs text-muted">
        Review
        <textarea
          name="review"
          rows={2}
          defaultValue={book.review ?? ""}
          className="mt-1 block w-full rounded-md border border-border-strong bg-field px-2 py-1.5 font-serif text-sm text-text"
        />
      </label>
      <div className="flex items-center gap-2.5">
        <button
          type="submit"
          disabled={submitting}
          className="min-h-[36px] rounded-md border border-gold bg-gold px-3 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
        >
          {submitting ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={onDone} className="text-xs text-muted hover:text-text">
          Cancel
        </button>
        {error && <span className="text-xs text-neg">{error}</span>}
      </div>
    </form>
  );
}

export function BookCard({
  book,
  notes,
  strategyTagNames,
}: {
  book: BookRow;
  notes: PersonalNoteWithBook[];
  strategyTagNames: string[];
}) {
  const router = useRouter();
  const [addingNote, setAddingNote] = useState(false);
  const [editingDetails, setEditingDetails] = useState(false);

  async function handleStatusChange(status: string) {
    await fetch(`/api/books/${book.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: status || null }),
    });
    router.refresh();
  }

  async function handleDeleteBook() {
    if (!(await undoableDelete(`Deleting "${book.title}" and its ${notes.length} note(s)`))) return;
    await fetch(`/api/books/${book.id}`, { method: "DELETE" });
    router.refresh();
  }

  const progressPct =
    book.status === "reading" && book.total_pages && book.current_page != null
      ? Math.min(100, Math.round((book.current_page / book.total_pages) * 100))
      : null;

  return (
    <section className="mj-fade-in overflow-hidden rounded-xl border border-border bg-panel transition-shadow duration-200 hover:shadow-lg hover:shadow-black/10">
      <div className="border-l-2 border-l-gold-border">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate font-serif text-base font-semibold">{book.title}</h3>
              {book.genre && <Chip variant="neutral">{book.genre}</Chip>}
            </div>
            {book.author && <p className="text-xs text-muted">{book.author}</p>}
            <div className="mt-1">
              <StarRating bookId={book.id} rating={book.rating} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={book.status ?? ""}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="min-h-[32px] rounded-md border border-border-strong bg-field px-2 text-xs text-text"
              aria-label={`Status for ${book.title}`}
            >
              <option value="">No status</option>
              {(Object.keys(STATUS_LABELS) as BookStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setAddingNote((v) => !v)}
              className="rounded-md border border-border-strong bg-panel-alt px-2.5 py-1 text-xs font-medium hover:bg-panel"
            >
              + Add note
            </button>
            <button
              type="button"
              onClick={() => setEditingDetails((v) => !v)}
              className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium hover:bg-panel"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={handleDeleteBook}
              className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium text-neg hover:bg-panel"
            >
              Delete
            </button>
          </div>
        </div>

        {progressPct != null && (
          <div className="px-4 pb-3">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-chip-neutral">
              <div className="h-full rounded-full bg-gold" style={{ width: `${progressPct}%` }} />
            </div>
            <p className="mt-1 text-xs text-muted">
              Page {book.current_page} of {book.total_pages} · {progressPct}%
            </p>
          </div>
        )}

        {(book.key_takeaway || book.review) && (
          <div className="border-t border-border px-4 py-3">
            {book.key_takeaway && (
              <p className="font-serif text-sm leading-relaxed text-text">
                <span className="mr-1 text-gold-light">💡</span>
                {book.key_takeaway}
              </p>
            )}
            {book.review && <p className="mt-1.5 whitespace-pre-wrap text-sm italic text-muted">{book.review}</p>}
          </div>
        )}

        {editingDetails && <EditBookDetailsForm book={book} onDone={() => setEditingDetails(false)} />}

        {addingNote && (
          <div className="px-4 pb-4">
            <AddNoteForm bookId={book.id} strategyTagNames={strategyTagNames} onDone={() => setAddingNote(false)} />
          </div>
        )}

        {notes.length > 0 ? (
          <div className="border-t border-border">
            {notes.map((n) => (
              <NoteRow key={n.id} note={n} showBook={false} strategyTagNames={strategyTagNames} />
            ))}
          </div>
        ) : (
          !addingNote && <p className="border-t border-border px-4 py-3 text-xs text-muted">No notes yet.</p>
        )}
      </div>
    </section>
  );
}

/** Books-tab reading stats (direct ask: "reading stats" as one of the tools a books-focused site would have) - plain Tailwind bars, no charting library. */
function ReadingStats({ books }: { books: BookRow[] }) {
  const finished = books.filter((b) => b.status === "finished");
  const reading = books.filter((b) => b.status === "reading");
  const thisYear = new Date().getFullYear();
  const finishedThisYear = finished.filter((b) => readYear(b.finished_at) === thisYear).length;

  const byGenre = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of books) {
      if (!b.genre) continue;
      counts.set(b.genre, (counts.get(b.genre) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort(([, a], [, b]) => b - a);
  }, [books]);

  const byYear = useMemo(() => {
    const counts = new Map<number, number>();
    for (const b of finished) {
      const year = readYear(b.finished_at);
      if (year == null) continue;
      counts.set(year, (counts.get(year) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort(([a], [b]) => b - a)
      .slice(0, 5);
  }, [finished]);

  const maxGenre = Math.max(1, ...byGenre.map(([, n]) => n));
  const maxYear = Math.max(1, ...byYear.map(([, n]) => n));

  if (books.length === 0) return null;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-panel p-4">
      <p className="text-sm text-muted">
        <b className="text-text">{books.length}</b> books · <b className="text-text">{finished.length}</b> finished ·{" "}
        <b className="text-text">{reading.length}</b> reading ·{" "}
        <b className="text-text">{finishedThisYear}</b> finished in {thisYear}
      </p>
      {(byGenre.length > 0 || byYear.length > 0) && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {byGenre.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className="text-xs font-semibold text-muted">By genre</p>
              {byGenre.map(([genre, count]) => (
                <div key={genre} className="flex items-center gap-2 text-xs">
                  <span className="w-24 shrink-0 truncate text-muted">{genre}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-chip-neutral">
                    <div className="h-full rounded-full bg-gold" style={{ width: `${(count / maxGenre) * 100}%` }} />
                  </div>
                  <span className="w-4 shrink-0 text-right text-muted">{count}</span>
                </div>
              ))}
            </div>
          )}
          {byYear.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className="text-xs font-semibold text-muted">Finished per year</p>
              {byYear.map(([year, count]) => (
                <div key={year} className="flex items-center gap-2 text-xs">
                  <span className="w-24 shrink-0 text-muted">{year}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-chip-neutral">
                    <div className="h-full rounded-full bg-gold" style={{ width: `${(count / maxYear) * 100}%` }} />
                  </div>
                  <span className="w-4 shrink-0 text-right text-muted">{count}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function PersonalSpaceView({
  books,
  notes,
  strategyTagNames,
}: {
  books: BookRow[];
  notes: PersonalNoteWithBook[];
  strategyTagNames: string[];
}) {
  const [view, setView] = useState<ViewMode>("book");
  const [search, setSearch] = useState("");

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(VIEW_STORAGE_KEY);
      if (stored === "book" || stored === "tag" || stored === "genre" || stored === "chronological") {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setView(stored);
      }
    } catch {
      // localStorage unavailable (private window etc.) - default to "book".
    }
  }, []);

  function choose(next: ViewMode) {
    setView(next);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }

  const filteredNotes = useMemo(
    () => (search.trim() ? notes.filter((n) => matchesSearch(n, search)) : notes),
    [notes, search],
  );

  const generalNotes = useMemo(() => filteredNotes.filter((n) => !n.book_id), [filteredNotes]);

  const notesByBook = useMemo(() => {
    const map = new Map<string, PersonalNoteWithBook[]>();
    for (const n of filteredNotes) {
      if (!n.book_id) continue;
      const list = map.get(n.book_id) ?? [];
      list.push(n);
      map.set(n.book_id, list);
    }
    return map;
  }, [filteredNotes]);

  const notesByTag = useMemo(() => {
    const map = new Map<string, PersonalNoteWithBook[]>();
    for (const n of filteredNotes) {
      const key = n.strategy_tag_name ?? "Untagged";
      const list = map.get(key) ?? [];
      list.push(n);
      map.set(key, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => {
      if (a === "Untagged") return 1;
      if (b === "Untagged") return -1;
      return a.localeCompare(b);
    });
  }, [filteredNotes]);

  const chronological = useMemo(() => [...filteredNotes].reverse(), [filteredNotes]);

  const visibleBooks = search.trim() ? books.filter((b) => (notesByBook.get(b.id)?.length ?? 0) > 0) : books;

  const booksByGenre = useMemo(() => {
    const map = new Map<string, BookRow[]>();
    for (const b of visibleBooks) {
      const key = b.genre ?? UNGENRED;
      const list = map.get(key) ?? [];
      list.push(b);
      map.set(key, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => {
      if (a === UNGENRED) return 1;
      if (b === UNGENRED) return -1;
      return a.localeCompare(b);
    });
  }, [visibleBooks]);

  const isEmpty = books.length === 0 && notes.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <ReadingStats books={books} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {([
            ["book", "By book"],
            ["tag", "By tag"],
            ["genre", "By genre"],
            ["chronological", "Chronological"],
          ] as Array<[ViewMode, string]>).map(([mode, label]) => (
            <span
              key={mode}
              role="button"
              tabIndex={0}
              onClick={() => choose(mode)}
              onKeyDown={(e) => e.key === "Enter" && choose(mode)}
              className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-medium ${
                view === mode ? "border-gold-border bg-gold-wash-strong text-gold-light" : "border-border-strong text-muted"
              }`}
            >
              {label}
            </span>
          ))}
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search…"
          className="min-h-[40px] w-64 rounded-lg border border-border-strong bg-field px-3 text-sm text-text"
        />
      </div>

      {isEmpty ? (
        <EmptyState>Nothing here yet. Add an entry or a book above to get started.</EmptyState>
      ) : view === "book" ? (
        <div className="flex flex-col gap-4">
          {generalNotes.length > 0 && (
            <section className="overflow-hidden rounded-xl border border-border bg-panel">
              <div className="border-l-2 border-l-gold-border">
                <h3 className="px-4 py-3.5 font-serif text-base font-semibold">General</h3>
                <div className="border-t border-border">
                  {generalNotes.map((n) => (
                    <NoteRow key={n.id} note={n} showBook={false} strategyTagNames={strategyTagNames} />
                  ))}
                </div>
              </div>
            </section>
          )}
          {visibleBooks.length === 0 && generalNotes.length === 0 ? (
            <EmptyState>No entries match &quot;{search}&quot;.</EmptyState>
          ) : (
            visibleBooks.map((b) => (
              <BookCard key={b.id} book={b} notes={notesByBook.get(b.id) ?? []} strategyTagNames={strategyTagNames} />
            ))
          )}
        </div>
      ) : view === "tag" ? (
        notesByTag.length === 0 ? (
          <EmptyState>No entries match &quot;{search}&quot;.</EmptyState>
        ) : (
          <div className="flex flex-col gap-4">
            {notesByTag.map(([tag, tagNotes]) => (
              <section key={tag} className="overflow-hidden rounded-xl border border-border bg-panel">
                <div className="border-l-2 border-l-gold-border">
                  <h3 className="px-4 py-3.5 font-serif text-base font-semibold">{tag}</h3>
                  <div className="border-t border-border">
                    {tagNotes.map((n) => (
                      <NoteRow key={n.id} note={n} showBook strategyTagNames={strategyTagNames} />
                    ))}
                  </div>
                </div>
              </section>
            ))}
          </div>
        )
      ) : view === "genre" ? (
        booksByGenre.length === 0 ? (
          <EmptyState>No books match &quot;{search}&quot;.</EmptyState>
        ) : (
          <div className="flex flex-col gap-6">
            {booksByGenre.map(([genre, genreBooks]) => (
              <div key={genre} className="flex flex-col gap-3">
                <h3 className="font-serif text-lg font-semibold">{genre}</h3>
                <div className="flex flex-col gap-4">
                  {genreBooks.map((b) => (
                    <BookCard
                      key={b.id}
                      book={b}
                      notes={notesByBook.get(b.id) ?? []}
                      strategyTagNames={strategyTagNames}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      ) : chronological.length === 0 ? (
        <EmptyState>No entries match &quot;{search}&quot;.</EmptyState>
      ) : (
        <section className="rounded-xl border border-border bg-panel">
          {chronological.map((n) => (
            <NoteRow key={n.id} note={n} showBook strategyTagNames={strategyTagNames} />
          ))}
        </section>
      )}
    </div>
  );
}
