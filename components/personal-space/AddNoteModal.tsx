"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { BookRow } from "@/lib/db/schema-types";

/** The primary way to add an entry - a book link is optional, so a life goal or study note doesn't need one (direct ask: "entries can optionally link to a book"). */
export function AddNoteModal({ books, strategyTagNames }: { books: BookRow[]; strategyTagNames: string[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const data = new FormData(e.currentTarget);
    const bookId = String(data.get("book_id") ?? "");
    const insight = String(data.get("insight") ?? "").trim();
    const pageRef = String(data.get("page_ref") ?? "").trim();
    const strategyTagName = String(data.get("strategy_tag_name") ?? "").trim();

    if (!insight) {
      setError("Write something.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/personal-notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          book_id: bookId || null,
          insight,
          page_ref: pageRef || null,
          strategy_tag_name: strategyTagName || null,
        }),
      });
      if (!res.ok) throw new Error("Couldn't save.");
      setOpen(false);
      formRef.current?.reset();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-[44px] items-center gap-2 rounded-lg border border-gold bg-gold px-3.5 font-semibold text-bg hover:bg-gold-hover"
      >
        + Add entry
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add entry"
        >
          <div className="w-full max-w-lg rounded-xl border border-border bg-panel p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-serif text-xl font-semibold">New entry</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="rounded-md p-1 text-muted hover:bg-panel-alt hover:text-text"
              >
                ✕
              </button>
            </div>

            <form ref={formRef} onSubmit={handleSubmit} className="flex flex-col gap-3">
              <label className="text-xs text-muted">
                What&apos;s on your mind?
                <textarea
                  name="insight"
                  required
                  rows={5}
                  autoFocus
                  placeholder="A goal, something you're studying, a book insight, how you see things right now…"
                  className="mt-1 block w-full rounded-lg border border-border-strong bg-field px-3 py-2 font-serif text-base text-text"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-muted">
                  Book <span className="text-muted">(optional)</span>
                  <select
                    name="book_id"
                    defaultValue=""
                    className="mt-1 block min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                  >
                    <option value="">None</option>
                    {books.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-muted">
                  Page/chapter <span className="text-muted">(optional)</span>
                  <input
                    type="text"
                    name="page_ref"
                    placeholder="e.g. p. 142"
                    className="mt-1 block min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                  />
                </label>
              </div>

              <label className="text-xs text-muted">
                Tag <span className="text-muted">(optional)</span>
                <input
                  type="text"
                  name="strategy_tag_name"
                  list="personal-space-strategy-tags"
                  autoComplete="off"
                  placeholder="Pick or type to create"
                  className="mt-1 block min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                />
                <datalist id="personal-space-strategy-tags">
                  {strategyTagNames.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </label>

              {error && <p className="text-sm text-neg">{error}</p>}

              <div className="mt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="min-h-[44px] rounded-lg border border-border-strong bg-panel-alt px-3.5 text-text hover:bg-panel"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] rounded-lg border border-gold bg-gold px-3.5 font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
                >
                  {submitting ? "Saving…" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
