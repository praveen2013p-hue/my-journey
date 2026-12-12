"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { Chip, type ChipVariant } from "@/components/Chip";
import { EmptyState } from "@/components/EmptyState";
import type { LifeEntryCategory, LifeEntryRow } from "@/lib/db/schema-types";
import { undoableDelete } from "@/lib/toast";

type Priority = "low" | "medium" | "high";
type ExtraField = "location" | "dates" | "cost" | "photo" | "price" | "link" | "priority" | "tag" | "target_date";

const PRIORITY_VARIANT: Record<Priority, ChipVariant> = { low: "neutral", medium: "amber", high: "red" };
const PRIORITY_LABEL: Record<Priority, string> = { low: "Low", medium: "Medium", high: "High" };

/** Which category-specific tools each tab's forms show (direct ask: each section gets the tools a dedicated site for that topic would have). */
const CATEGORY_FIELDS: Record<LifeEntryCategory, ExtraField[]> = {
  travel: ["location", "dates", "cost", "photo"],
  wishlist: ["price", "link", "priority"],
  dream: ["tag", "target_date"],
  life: ["tag", "target_date"],
  things_to_experience: ["tag", "location", "priority"],
  financial_plan: ["cost", "target_date"],
  next_action: ["priority", "target_date"],
};

/** `done` keeps meaning "complete" for this category - just labeled the way that category would say it. */
const DONE_LABEL: Record<LifeEntryCategory, { active: string; action: string }> = {
  travel: { active: "Visited", action: "Mark visited" },
  wishlist: { active: "Got it", action: "Mark got it" },
  dream: { active: "Achieved", action: "Mark achieved" },
  life: { active: "Done", action: "Mark done" },
  things_to_experience: { active: "Experienced", action: "Mark experienced" },
  financial_plan: { active: "Achieved", action: "Mark achieved" },
  next_action: { active: "Done", action: "Mark done" },
};

/** The "cost" field means something different per category - this app's one "amount" field reused (direct ask: no new column for a near-identical number). */
function costFieldLabel(category: LifeEntryCategory): string {
  return category === "financial_plan" ? "Target amount (₹)" : "Cost";
}

/** Resizes/compresses an image client-side to a small JPEG data URL - this app has no object storage (lib/db/schema-types.ts), so a photo is stored directly as a data URL, and a single small image doesn't need one. */
export async function compressImageToDataUrl(file: File, maxDimension = 1000, quality = 0.72): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't resize images.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

function formatDate(value: string): string {
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function formatDateRange(start: string | null, end: string | null): string | null {
  if (!start && !end) return null;
  if (start && end) return `${formatDate(start)} – ${formatDate(end)}`;
  return formatDate((start ?? end) as string);
}

interface ExtraValues {
  location: string;
  start_date: string;
  end_date: string;
  cost: string;
  photo_url: string;
  price: string;
  link: string;
  priority: Priority | "";
  category_tag: string;
  target_date: string;
}

function emptyExtra(entry?: LifeEntryRow): ExtraValues {
  return {
    location: entry?.location ?? "",
    start_date: entry?.start_date ?? "",
    end_date: entry?.end_date ?? "",
    cost: entry?.cost != null ? String(entry.cost) : "",
    photo_url: entry?.photo_url ?? "",
    price: entry?.price != null ? String(entry.price) : "",
    link: entry?.link ?? "",
    priority: entry?.priority ?? "",
    category_tag: entry?.category_tag ?? "",
    target_date: entry?.target_date ?? "",
  };
}

/** The category-specific inputs - shared by the add and edit forms so travel/wishlist/dream/life/things-to-experience each render their own tools without duplicating the form twice. */
function ExtraFields({
  category,
  values,
  onChange,
  tagOptions,
}: {
  category: LifeEntryCategory;
  values: ExtraValues;
  onChange: (next: ExtraValues) => void;
  tagOptions: string[];
}) {
  const fields = CATEGORY_FIELDS[category];
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);

  function set<K extends keyof ExtraValues>(key: K, value: ExtraValues[K]) {
    onChange({ ...values, [key]: value });
  }

  async function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(null);
    setCompressing(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      set("photo_url", dataUrl);
    } catch {
      setPhotoError("Couldn't process that photo - try a different file.");
    } finally {
      setCompressing(false);
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-2.5">
      {fields.includes("location") && (
        <label className="text-xs text-muted">
          Location
          <input
            type="text"
            value={values.location}
            onChange={(e) => set("location", e.target.value)}
            placeholder="e.g. Kyoto, Japan"
            className="mt-1 block min-h-[40px] w-44 rounded-lg border border-border-strong bg-field px-3 py-1.5 text-sm text-text"
          />
        </label>
      )}
      {fields.includes("dates") && (
        <>
          <label className="text-xs text-muted">
            From
            <input
              type="date"
              value={values.start_date}
              onChange={(e) => set("start_date", e.target.value)}
              className="mt-1 block min-h-[40px] rounded-lg border border-border-strong bg-field px-2 py-1.5 text-sm text-text"
            />
          </label>
          <label className="text-xs text-muted">
            To
            <input
              type="date"
              value={values.end_date}
              onChange={(e) => set("end_date", e.target.value)}
              className="mt-1 block min-h-[40px] rounded-lg border border-border-strong bg-field px-2 py-1.5 text-sm text-text"
            />
          </label>
        </>
      )}
      {fields.includes("cost") && (
        <label className="text-xs text-muted">
          {costFieldLabel(category)}
          <input
            type="number"
            min="0"
            step="0.01"
            value={values.cost}
            onChange={(e) => set("cost", e.target.value)}
            placeholder="0"
            className="mt-1 block min-h-[40px] w-28 rounded-lg border border-border-strong bg-field px-3 py-1.5 text-sm text-text"
          />
        </label>
      )}
      {fields.includes("photo") && (
        <label className="text-xs text-muted">
          Photo
          <input
            type="file"
            accept="image/*"
            onChange={handlePhotoChange}
            className="mt-1 block max-w-[180px] text-xs text-muted file:mr-2 file:min-h-[32px] file:rounded-md file:border file:border-border-strong file:bg-panel-alt file:px-2 file:text-xs file:text-text"
          />
          {compressing && <span className="mt-1 block text-xs text-muted">Processing…</span>}
          {photoError && <span className="mt-1 block text-xs text-neg">{photoError}</span>}
          {values.photo_url && !compressing && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={values.photo_url} alt="" className="mt-1.5 h-12 w-12 rounded-md border border-border object-cover" />
          )}
        </label>
      )}
      {fields.includes("price") && (
        <label className="text-xs text-muted">
          Price
          <input
            type="number"
            min="0"
            step="0.01"
            value={values.price}
            onChange={(e) => set("price", e.target.value)}
            placeholder="0"
            className="mt-1 block min-h-[40px] w-28 rounded-lg border border-border-strong bg-field px-3 py-1.5 text-sm text-text"
          />
        </label>
      )}
      {fields.includes("link") && (
        <label className="text-xs text-muted">
          Link
          <input
            type="url"
            value={values.link}
            onChange={(e) => set("link", e.target.value)}
            placeholder="https://…"
            className="mt-1 block min-h-[40px] w-48 rounded-lg border border-border-strong bg-field px-3 py-1.5 text-sm text-text"
          />
        </label>
      )}
      {fields.includes("priority") && (
        <label className="text-xs text-muted">
          Priority
          <select
            value={values.priority}
            onChange={(e) => set("priority", e.target.value as Priority | "")}
            className="mt-1 block min-h-[40px] rounded-lg border border-border-strong bg-field px-2 py-1.5 text-sm text-text"
          >
            <option value="">None</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </label>
      )}
      {fields.includes("tag") && (
        <label className="text-xs text-muted">
          Category
          <input
            type="text"
            list={`category-tags-${category}`}
            value={values.category_tag}
            onChange={(e) => set("category_tag", e.target.value)}
            placeholder="e.g. Career, Health"
            className="mt-1 block min-h-[40px] w-36 rounded-lg border border-border-strong bg-field px-3 py-1.5 text-sm text-text"
          />
          <datalist id={`category-tags-${category}`}>
            {tagOptions.map((tag) => (
              <option key={tag} value={tag} />
            ))}
          </datalist>
        </label>
      )}
      {fields.includes("target_date") && (
        <label className="text-xs text-muted">
          Target date
          <input
            type="date"
            value={values.target_date}
            onChange={(e) => set("target_date", e.target.value)}
            className="mt-1 block min-h-[40px] rounded-lg border border-border-strong bg-field px-2 py-1.5 text-sm text-text"
          />
        </label>
      )}
    </div>
  );
}

function extraPayload(values: ExtraValues) {
  return {
    location: values.location.trim() || null,
    start_date: values.start_date || null,
    end_date: values.end_date || null,
    cost: values.cost ? Number(values.cost) : null,
    photo_url: values.photo_url || null,
    price: values.price ? Number(values.price) : null,
    link: values.link.trim() || null,
    priority: values.priority || null,
    category_tag: values.category_tag.trim() || null,
    target_date: values.target_date || null,
  };
}

function AddEntryForm({
  category,
  tagOptions,
  onDone,
}: {
  category: LifeEntryCategory;
  tagOptions: string[];
  onDone: () => void;
}) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extra, setExtra] = useState<ExtraValues>(emptyExtra());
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
        body: JSON.stringify({ category, title, note: note || null, ...extraPayload(extra) }),
      });
      if (!res.ok) throw new Error("Couldn't save.");
      formRef.current?.reset();
      setExtra(emptyExtra());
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
      <ExtraFields category={category} values={extra} onChange={setExtra} tagOptions={tagOptions} />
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

function MetaLine({ entry }: { entry: LifeEntryRow }) {
  const dateRange = formatDateRange(entry.start_date, entry.end_date);
  const pieces: React.ReactNode[] = [];

  if (entry.category_tag) pieces.push(<Chip key="tag" variant="gold">{entry.category_tag}</Chip>);
  if (entry.priority) {
    pieces.push(
      <Chip key="priority" variant={PRIORITY_VARIANT[entry.priority]}>
        {PRIORITY_LABEL[entry.priority]} priority
      </Chip>,
    );
  }
  if (entry.location) pieces.push(<span key="location">📍 {entry.location}</span>);
  if (dateRange) pieces.push(<span key="dates">📅 {dateRange}</span>);
  if (entry.target_date) pieces.push(<span key="target">🎯 by {formatDate(entry.target_date)}</span>);
  if (entry.cost != null) {
    pieces.push(
      entry.category === "financial_plan" ? (
        <span key="cost">🎯 Target: ₹{entry.cost.toLocaleString("en-IN")}</span>
      ) : (
        <span key="cost">💰 {entry.cost.toLocaleString()}</span>
      ),
    );
  }
  if (entry.price != null) pieces.push(<span key="price">💲 {entry.price.toLocaleString()}</span>);
  if (entry.link) {
    pieces.push(
      <a key="link" href={entry.link} target="_blank" rel="noreferrer" className="text-gold-light underline">
        🔗 Link
      </a>,
    );
  }

  if (pieces.length === 0 && !entry.photo_url) return null;

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted">
      {pieces}
      {entry.photo_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={entry.photo_url} alt="" className="h-10 w-10 rounded-md border border-border object-cover" />
      )}
    </div>
  );
}

function EntryRow({ entry, tagOptions }: { entry: LifeEntryRow; tagOptions: string[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const doneLabel = DONE_LABEL[entry.category];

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
    if (!(await undoableDelete("Deleting this entry"))) return;
    await fetch(`/api/life-entries/${entry.id}`, { method: "DELETE" });
    router.refresh();
  }

  if (editing) {
    return (
      <EditEntryForm
        entry={entry}
        tagOptions={tagOptions}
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
        aria-label={entry.done ? "Mark not done" : doneLabel.action}
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
          entry.done ? "border-gold bg-gold text-bg" : "border-border-strong bg-field"
        }`}
      >
        {entry.done && "✓"}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className={`font-serif text-[15px] leading-snug ${entry.done ? "text-muted line-through" : "text-text"}`}>
            {entry.title}
          </p>
          {entry.done && <Chip variant="green">{doneLabel.active}</Chip>}
        </div>
        {entry.note && <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{entry.note}</p>}
        <MetaLine entry={entry} />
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

function EditEntryForm({
  entry,
  tagOptions,
  onDone,
}: {
  entry: LifeEntryRow;
  tagOptions: string[];
  onDone: () => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extra, setExtra] = useState<ExtraValues>(emptyExtra(entry));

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
        body: JSON.stringify({ title, note: note || null, ...extraPayload(extra) }),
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
      <ExtraFields category={entry.category} values={extra} onChange={setExtra} tagOptions={tagOptions} />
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
  currentNetWorth,
}: {
  category: LifeEntryCategory;
  label: string;
  entries: LifeEntryRow[];
  /** Only rendered (as a context banner) for the financial_plan category - DECISIONS.md. */
  currentNetWorth?: number | null;
}) {
  const [adding, setAdding] = useState(false);
  const tagOptions = useMemo(
    () => Array.from(new Set(entries.map((e) => e.category_tag).filter((t): t is string => Boolean(t)))).sort(),
    [entries],
  );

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

      {category === "financial_plan" && currentNetWorth != null && (
        <div
          className="rounded-lg border border-gold-border/40 bg-gold-wash px-4 py-3 text-sm"
          title="Combined Mutual Funds + NPS, from the Net Worth page - not tied to any one goal below, since which goal a rupee counts toward is yours to judge, not this app's to guess."
        >
          Where you stand right now: <span className="font-semibold">₹{currentNetWorth.toLocaleString("en-IN")}</span>{" "}
          combined net worth
        </div>
      )}

      {adding && <AddEntryForm category={category} tagOptions={tagOptions} onDone={() => setAdding(false)} />}

      {entries.length === 0 && !adding ? (
        <EmptyState>Nothing here yet. Add your first entry above.</EmptyState>
      ) : (
        entries.length > 0 && (
          <section className="rounded-xl border border-border bg-panel">
            {[...entries].reverse().map((entry) => (
              <EntryRow key={entry.id} entry={entry} tagOptions={tagOptions} />
            ))}
          </section>
        )
      )}
    </div>
  );
}
