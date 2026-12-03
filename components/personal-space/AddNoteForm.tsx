"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Adds a note already scoped to one book - no book picker, since the caller already knows which book's "+ Add note" was clicked. */
export function AddNoteForm({
  bookId,
  strategyTagNames,
  onDone,
}: {
  bookId: string;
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
      setError("Enter what you learned.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/personal-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          book_id: bookId,
          insight,
          page_ref: pageRef || null,
          strategy_tag_name: strategyTagName || null,
        }),
      });
      if (!res.ok) throw new Error("Couldn't save the note.");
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
      className="flex flex-col gap-2.5 rounded-lg border border-border-strong bg-panel-alt p-3"
    >
      <label className="text-[10px] text-muted">
        What did you learn?
        <textarea
          name="insight"
          required
          rows={3}
          autoFocus
          className="mt-0.5 block w-full rounded-md border border-border-strong bg-field px-2 py-1.5 font-serif text-sm text-text"
        />
      </label>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-[10px] text-muted">
          Page/chapter <span className="text-muted">(optional)</span>
          <input
            type="text"
            name="page_ref"
            placeholder="e.g. p. 142"
            className="mt-0.5 block min-h-[36px] w-32 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
          />
        </label>
        <label className="text-[10px] text-muted">
          Tag <span className="text-muted">(optional)</span>
          <input
            type="text"
            name="strategy_tag_name"
            list="personal-space-note-form-tags"
            autoComplete="off"
            placeholder="Pick or type to create"
            className="mt-0.5 block min-h-[36px] w-44 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
          />
          <datalist id="personal-space-note-form-tags">
            {strategyTagNames.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </label>
        <button
          type="submit"
          disabled={submitting}
          className="min-h-[36px] rounded-md border border-gold bg-gold px-2.5 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
        >
          {submitting ? "Saving…" : "Save note"}
        </button>
        <button type="button" onClick={onDone} className="text-xs text-muted hover:text-text">
          Cancel
        </button>
      </div>
      {error && <span className="text-xs text-neg">{error}</span>}
    </form>
  );
}
