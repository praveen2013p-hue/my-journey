"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Chip } from "@/components/Chip";
import { EmptyState } from "@/components/EmptyState";
import type { BookNoteWithBook } from "@/lib/book-notes-data";
import type { BookRow, BookStatus } from "@/lib/db/schema-types";
import { AddNoteForm } from "./AddNoteForm";
import { STATUS_LABELS } from "./AddBookModal";

type ViewMode = "book" | "tag" | "chronological";
const VIEW_STORAGE_KEY = "mj.bookNotes.view";

function matchesSearch(note: BookNoteWithBook, query: string): boolean {
  const q = query.toLowerCase();
  return (
    note.insight.toLowerCase().includes(q) ||
    note.bookTitle.toLowerCase().includes(q) ||
    (note.bookAuthor?.toLowerCase().includes(q) ?? false) ||
    (note.strategy_tag_name?.toLowerCase().includes(q) ?? false)
  );
}

function NoteRow({ note, showBook }: { note: BookNoteWithBook; showBook: boolean }) {
  const router = useRouter();

  async function handleDelete() {
    if (!confirm("Delete this note? This can't be undone.")) return;
    await fetch(`/api/book-notes/${note.id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-1.5 border-b border-border/60 px-3 py-2.5 last:border-b-0">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 flex-1 whitespace-pre-wrap text-sm text-text">{note.insight}</p>
        <button
          type="button"
          onClick={handleDelete}
          className="shrink-0 rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium text-neg hover:bg-panel"
        >
          Delete
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        {showBook && (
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
  notes: BookNoteWithBook[];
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
    <section className="rounded-xl border border-border bg-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold">{book.title}</h3>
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
            className="rounded-md border border-gold bg-gold px-2.5 py-1 text-xs font-semibold text-bg hover:bg-gold-hover"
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
        <div className="border-t border-border p-3">
          <AddNoteForm bookId={book.id} strategyTagNames={strategyTagNames} onDone={() => setAddingNote(false)} />
        </div>
      )}

      {notes.length > 0 ? (
        <div className="border-t border-border">
          {notes.map((n) => (
            <NoteRow key={n.id} note={n} showBook={false} />
          ))}
        </div>
      ) : (
        !addingNote && <p className="border-t border-border px-4 py-3 text-xs text-muted">No notes yet.</p>
      )}
    </section>
  );
}

export function BookNotesView({
  books,
  notes,
  strategyTagNames,
}: {
  books: BookRow[];
  notes: BookNoteWithBook[];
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

  const notesByBook = useMemo(() => {
    const map = new Map<string, BookNoteWithBook[]>();
    for (const n of filteredNotes) {
      const list = map.get(n.book_id) ?? [];
      list.push(n);
      map.set(n.book_id, list);
    }
    return map;
  }, [filteredNotes]);

  const notesByTag = useMemo(() => {
    const map = new Map<string, BookNoteWithBook[]>();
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
          placeholder="Search notes, books, tags…"
          className="min-h-[40px] w-64 rounded-lg border border-border-strong bg-field px-3 text-sm text-text"
        />
      </div>

      {books.length === 0 ? (
        <EmptyState>No books yet. Add your first one above.</EmptyState>
      ) : view === "book" ? (
        visibleBooks.length === 0 ? (
          <EmptyState>No books or notes match &quot;{search}&quot;.</EmptyState>
        ) : (
          <div className="flex flex-col gap-4">
            {visibleBooks.map((b) => (
              <BookCard key={b.id} book={b} notes={notesByBook.get(b.id) ?? []} strategyTagNames={strategyTagNames} />
            ))}
          </div>
        )
      ) : view === "tag" ? (
        notesByTag.length === 0 ? (
          <EmptyState>No notes match &quot;{search}&quot;.</EmptyState>
        ) : (
          <div className="flex flex-col gap-4">
            {notesByTag.map(([tag, tagNotes]) => (
              <section key={tag} className="rounded-xl border border-border bg-panel">
                <h3 className="px-4 py-3.5 text-sm font-semibold">{tag}</h3>
                <div className="border-t border-border">
                  {tagNotes.map((n) => (
                    <NoteRow key={n.id} note={n} showBook />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )
      ) : chronological.length === 0 ? (
        <EmptyState>No notes match &quot;{search}&quot;.</EmptyState>
      ) : (
        <section className="rounded-xl border border-border bg-panel">
          {chronological.map((n) => (
            <NoteRow key={n.id} note={n} showBook />
          ))}
        </section>
      )}
    </div>
  );
}
