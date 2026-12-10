"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { BookStatus } from "@/lib/db/schema-types";
import { ReadDatePicker, readDateIso, type ReadDateValue } from "./ReadDatePicker";
import { CoverPicker } from "./CoverPicker";

export const STATUS_LABELS: Record<BookStatus, string> = {
  want_to_read: "Want to read",
  reading: "Reading",
  finished: "Finished",
};

export function AddBookModal({ genreOptions }: { genreOptions: string[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [status, setStatus] = useState("");
  const thisYear = new Date().getFullYear();
  const [readDate, setReadDate] = useState<ReadDateValue>({
    year: thisYear,
    month: null,
    day: null,
  });
  const [added, setAdded] = useState<string[]>([]);
  const [keepOpen, setKeepOpen] = useState(false);
  const [titleText, setTitleText] = useState("");
  const [authorText, setAuthorText] = useState("");
  const [cover, setCover] = useState<string | null>(null);
  const [pickerKey, setPickerKey] = useState(0);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const data = new FormData(e.currentTarget);
    const title = String(data.get("title") ?? "").trim();
    const author = String(data.get("author") ?? "").trim();
    const genre = String(data.get("genre") ?? "").trim();
    const totalPagesRaw = String(data.get("total_pages") ?? "").trim();

    if (!title) {
      setError("Enter a title.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/books", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          author: author || null,
          status: status || null,
          genre: genre || null,
          total_pages: totalPagesRaw ? Number(totalPagesRaw) : null,
          ...(status === "finished" ? { finished_at: readDateIso(readDate) } : {}),
          ...(cover ? { cover_url: cover } : {}),
        }),
      });
      if (!res.ok) throw new Error("Couldn't save the book.");
      formRef.current?.reset();
      setTitleText("");
      setAuthorText("");
      setCover(null);
      setPickerKey((k) => k + 1);
      router.refresh();
      if (keepOpen) {
        // Back-filling a reading history: keep the status and year, clear the rest.
        setAdded((cur) => [title, ...cur]);
        formRef.current?.querySelector<HTMLInputElement>("#book-title")?.focus();
      } else {
        setOpen(false);
        setAdded([]);
      }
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
        className="flex min-h-[44px] items-center gap-2 rounded-lg border border-border-strong bg-panel-alt px-3.5 font-medium text-text hover:bg-panel"
      >
        + Add book
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add book"
        >
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-xl border border-border bg-panel p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-serif text-xl font-semibold">Add book</h2>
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
              <div>
                <label htmlFor="book-title" className="mb-1 block text-xs text-muted">
                  Title
                </label>
                <input
                  id="book-title"
                  name="title"
                  required
                  value={titleText}
                  onChange={(e) => setTitleText(e.target.value)}
                  autoComplete="off"
                  className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                />
              </div>
              <div>
                <label htmlFor="book-author" className="mb-1 block text-xs text-muted">
                  Author <span className="text-muted">(optional)</span>
                </label>
                <input
                  id="book-author"
                  name="author"
                  value={authorText}
                  onChange={(e) => setAuthorText(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                />
              </div>
              <CoverPicker key={pickerKey} title={titleText} author={authorText} value={cover} onChange={setCover} />
              <div>
                <label htmlFor="book-status" className="mb-1 block text-xs text-muted">
                  Status <span className="text-muted">(optional)</span>
                </label>
                <select
                  id="book-status"
                  name="status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                >
                  <option value="">No status</option>
                  {(Object.keys(STATUS_LABELS) as BookStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="book-genre" className="mb-1 block text-xs text-muted">
                    Genre <span className="text-muted">(optional)</span>
                  </label>
                  <input
                    id="book-genre"
                    name="genre"
                    list="book-genre-options"
                    autoComplete="off"
                    className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                  />
                  <datalist id="book-genre-options">
                    {genreOptions.map((g) => (
                      <option key={g} value={g} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label htmlFor="book-total-pages" className="mb-1 block text-xs text-muted">
                    Pages <span className="text-muted">(optional)</span>
                  </label>
                  <input
                    id="book-total-pages"
                    name="total_pages"
                    type="number"
                    min="1"
                    className="min-h-[44px] w-full rounded-lg border border-border-strong bg-field px-3 py-2 text-text"
                  />
                </div>
              </div>

              {status === "finished" && (
                <div className="rounded-lg border border-gold-border bg-gold-wash p-3">
                  <p className="mb-2 text-xs font-medium text-gold-light">
                    When did you read it? Just the year is fine for older books.
                  </p>
                  <ReadDatePicker value={readDate} onChange={setReadDate} thisYear={thisYear} idPrefix="add-read" />
                </div>
              )}

              {added.length > 0 && (
                <p className="text-xs text-pos">
                  ✓ Added {added.length}: {added.slice(0, 3).join(", ")}
                  {added.length > 3 ? "…" : ""}
                </p>
              )}

              {error && <p className="text-sm text-neg">{error}</p>}

              <div className="mt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setAdded([]);
                  }}
                  className="min-h-[44px] rounded-lg border border-border-strong bg-panel-alt px-3.5 text-text hover:bg-panel"
                >
                  {added.length ? "Done" : "Cancel"}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  onClick={() => setKeepOpen(true)}
                  className="min-h-[44px] rounded-lg border border-gold-border px-3.5 text-sm font-medium text-gold-light hover:bg-gold-wash disabled:opacity-60"
                >
                  Save &amp; add another
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  onClick={() => setKeepOpen(false)}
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
