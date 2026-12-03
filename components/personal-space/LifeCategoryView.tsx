"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { EmptyState } from "@/components/EmptyState";
import type { LifeEntryCategory, LifeEntryRow } from "@/lib/db/schema-types";

function AddEntryForm({ category, onDone }: { category: LifeEntryCategory; onDone: () => void }) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const data = new FormData(e.currentTarget);
    const title = String(data.get("title") ?? "").trim();
    const note = String(data.get("note") ?? "").trim();

    if (!title) {
      setError("Write something.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/life-entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, title, note: note || null }),
      });
      if (!res.ok) throw new Error("Couldn't save.");
      formRef.current?.reset();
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
      ref={formRef}
      onSubmit={handleSubmit}
      className="flex flex-col gap-2.5 rounded-xl border border-border bg-panel p-4"
    >
      <input
        type="text"
        name="title"
        required
        autoFocus
        placeholder="Title"
        className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 font-serif text-base text-text"
      />
      <textarea
        name="note"
        rows={2}
        placeholder="Add detail (optional)"
        className="w-full rounded-lg border border-border-strong bg-field px-3 py-2 font-serif text-sm text-text"
      />
      <div className="flex items-center gap-2.5">
        <button
          type="submit"
          disabled={submitting}
          className="min-h-[40px] rounded-lg border border-gold bg-gold px-3.5 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
        >
          {submitting ? "Saving…" : "Save"}
        </button>
        {error && <span className="text-xs text-neg">{error}</span>}
      </div>
    </form>
  );
}

function EntryRow({ entry }: { entry: LifeEntryRow }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  async function toggleDone() {
    setBusy(true);
    try {
      await fetch(`/api/life-entries/${entry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ done: !entry.done }),
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!confirm("Delete this entry? This can't be undone.")) return;
    await fetch(`/api/life-entries/${entry.id}`, { method: "DELETE" });
    router.refresh();
  }

  if (editing) {
    return (
      <EditEntryForm
        entry={entry}
        onDone={() => {
          setEditing(false);
          router.refresh();
        }}
      />
    );
  }

  return (
    <div className="flex items-start gap-3 border-b border-border/60 px-4 py-3.5 last:border-b-0">
      <button
        type="button"
        onClick={toggleDone}
        disabled={busy}
        aria-label={entry.done ? "Mark not done" : "Mark done"}
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
          entry.done ? "border-gold bg-gold text-bg" : "border-border-strong bg-field"
        }`}
      >
        {entry.done && "✓"}
      </button>
      <div className="min-w-0 flex-1">
        <p className={`font-serif text-[15px] leading-snug ${entry.done ? "text-muted line-through" : "text-text"}`}>
          {entry.title}
        </p>
        {entry.note && (
          <p className={`mt-1 whitespace-pre-wrap text-sm ${entry.done ? "text-muted" : "text-muted"}`}>
            {entry.note}
          </p>
        )}
      </div>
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
  );
}

function EditEntryForm({ entry, onDone }: { entry: LifeEntryRow; onDone: () => void }) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const data = new FormData(e.currentTarget);
    const title = String(data.get("title") ?? "").trim();
    const note = String(data.get("note") ?? "").trim();

    if (!title) {
      setError("This can't be empty.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/life-entries/${entry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, note: note || null }),
      });
      if (!res.ok) throw new Error("Couldn't save changes.");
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
      className="flex flex-col gap-2.5 border-b border-border/60 bg-panel-alt p-4 last:border-b-0"
    >
      <input
        type="text"
        name="title"
        required
        autoFocus
        defaultValue={entry.title}
        className="min-h-[40px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 font-serif text-base text-text"
      />
      <textarea
        name="note"
        rows={2}
        defaultValue={entry.note ?? ""}
        className="w-full rounded-lg border border-border-strong bg-field px-3 py-2 font-serif text-sm text-text"
      />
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

export function LifeCategoryView({
  category,
  label,
  entries,
}: {
  category: LifeEntryCategory;
  label: string;
  entries: LifeEntryRow[];
}) {
  const [adding, setAdding] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-xl font-semibold">{label}</h2>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="flex min-h-[40px] items-center gap-2 rounded-lg border border-gold bg-gold px-3.5 text-sm font-semibold text-bg hover:bg-gold-hover"
        >
          + Add entry
        </button>
      </div>

      {adding && <AddEntryForm category={category} onDone={() => setAdding(false)} />}

      {entries.length === 0 && !adding ? (
        <EmptyState>Nothing here yet. Add your first entry above.</EmptyState>
      ) : (
        entries.length > 0 && (
          <section className="rounded-xl border border-border bg-panel">
            {[...entries].reverse().map((entry) => (
              <EntryRow key={entry.id} entry={entry} />
            ))}
          </section>
        )
      )}
    </div>
  );
}
