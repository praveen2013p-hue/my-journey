"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Chip } from "@/components/Chip";
import { EmptyState } from "@/components/EmptyState";
import type { PersonalNoteWithBook } from "@/lib/personal-space-data";
import type { BookRow, BookStatus } from "@/lib/db/schema-types";
import { AddNoteForm } from "./AddNoteForm";
import { STATUS_LABELS } from "./AddBookModal";

type ViewMode = "book" | "tag" | "chronological";
const VIEW_STORAGE_KEY = "mj.personalSpace.view";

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
    if (!confirm("Delete this entry? This can't be undone.")) return;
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

function BookCard({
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

  async function handleStatusChange(status: string) {
    await fetch(`/api/books/${book.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: status || null }),
    });
    router.refresh();
  }

  async function handleDeleteBook() {
    if (!confirm(`Delete "${book.title}" and all ${notes.length} note(s) under it? This can't be undone.`)) return;
    await fetch(`/api/books/${book.id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-panel">
      <div className="border-l-2 border-l-gold-border">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div className="min-w-0">
            <h3 className="truncate font-serif text-base font-semibold">{book.title}</h3>
            {book.author && <p className="text-xs text-muted">{book.author}</p>}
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
              onClick={handleDeleteBook}
              className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium text-neg hover:bg-panel"
            >
              Delete
            </button>
          </div>
        </div>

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
      if (stored === "book" || stored === "tag" || stored === "chronological") {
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

  const isEmpty = books.length === 0 && notes.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {([
            ["book", "By book"],
            ["tag", "By tag"],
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
