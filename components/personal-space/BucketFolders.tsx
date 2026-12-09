"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { LifeEntryRow } from "@/lib/db/schema-types";
import { destinationGradient } from "@/lib/personal-space/travel";
import {
  FOLDER_SUGGESTIONS,
  UNSORTED,
  cleanFolderName,
  folderNameProblem,
  inFolder,
  type BucketFolder,
} from "@/lib/personal-space/bucket-folders";

const FOLDER_ICONS: Record<string, string> = {
  india: "🇮🇳",
  europe: "🏰",
  adventure: "🪂",
  trekking: "🥾",
  beaches: "🏖",
  beach: "🏖",
  mountains: "🏔",
  unsorted: "🗂",
};

export function folderIcon(name: string): string {
  return FOLDER_ICONS[name.toLowerCase()] ?? "📁";
}

async function setFolder(ids: string[], folder: string | null): Promise<void> {
  const results = await Promise.all(
    ids.map((id) =>
      fetch(`/api/life-entries/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category_tag: folder }),
      }),
    ),
  );
  if (results.some((r) => !r.ok)) throw new Error("Some places didn't move.");
}

export async function moveToFolder(id: string, folder: string | null) {
  await setFolder([id], folder);
}

function Collage({ folder }: { folder: BucketFolder }) {
  const cells = folder.covers.slice(0, 4);
  if (cells.length === 0) {
    return (
      <div
        className="flex h-full w-full items-center justify-center text-5xl"
        style={{ background: destinationGradient(folder.name) }}
      >
        <span aria-hidden="true" className="opacity-80">
          {folderIcon(folder.name)}
        </span>
      </div>
    );
  }
  return (
    <div
      className={`grid h-full w-full gap-0.5 ${cells.length === 1 ? "grid-cols-1" : "grid-cols-2"} ${cells.length > 2 ? "grid-rows-2" : ""}`}
    >
      {cells.map((p, i) =>
        p.photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={p.id}
            src={p.photo_url}
            alt=""
            className={`h-full w-full object-cover ${cells.length === 3 && i === 0 ? "row-span-2" : ""}`}
          />
        ) : (
          <div
            key={p.id}
            className={`flex h-full w-full items-end p-1.5 ${cells.length === 3 && i === 0 ? "row-span-2" : ""}`}
            style={{ background: destinationGradient(p.location ?? p.title) }}
          >
            <span className="truncate text-[10px] font-semibold text-white/85">
              {p.location ?? p.title}
            </span>
          </div>
        ),
      )}
    </div>
  );
}

/**
 * The folder shelf above the bucket list: "All" plus one tile per folder
 * (photo collage, name, count), and a "+ New folder" tile. The open
 * folder gets a header with Rename and Delete folder.
 */
export function BucketFolders({
  places,
  folders,
  active,
  onSelect,
  onCreate,
  onRenamed,
  onDeleted,
}: {
  places: LifeEntryRow[];
  folders: BucketFolder[];
  active: string | null;
  onSelect: (folder: string | null) => void;
  onCreate: (name: string) => void;
  onRenamed: (from: string, to: string) => void;
  onDeleted: (name: string) => void;
}) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const names = folders.filter((f) => f.name !== UNSORTED).map((f) => f.name);
  const current = folders.find((f) => f.name === active) ?? null;
  const unusedSuggestions = FOLDER_SUGGESTIONS.filter(
    (s) => !names.some((n) => n.toLowerCase() === s.toLowerCase()),
  );

  function create(raw: string) {
    const problem = folderNameProblem(raw, names);
    if (problem) {
      setError(problem);
      return;
    }
    const name = cleanFolderName(raw);
    onCreate(name);
    onSelect(name);
    setCreating(false);
    setDraft("");
    setError(null);
  }

  async function rename() {
    if (!current) return;
    const problem = folderNameProblem(draft, names, current.name);
    if (problem) {
      setError(problem);
      return;
    }
    const to = cleanFolderName(draft);
    setBusy(true);
    setError(null);
    try {
      await setFolder(
        inFolder(places, current.name).map((p) => p.id),
        to,
      );
      onRenamed(current.name, to);
      onSelect(to);
      setRenaming(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't rename.");
    } finally {
      setBusy(false);
    }
  }

  async function removeFolder() {
    if (!current) return;
    const n = current.count;
    const msg = n
      ? `Delete the folder "${current.name}"? Its ${n} place${n === 1 ? "" : "s"} stay on your bucket list, under ${UNSORTED}.`
      : `Delete the empty folder "${current.name}"?`;
    if (!confirm(msg)) return;
    setBusy(true);
    try {
      await setFolder(
        inFolder(places, current.name).map((p) => p.id),
        null,
      );
      onDeleted(current.name);
      onSelect(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete.");
    } finally {
      setBusy(false);
    }
  }

  const tile =
    "ps-folder-tile group relative flex w-40 shrink-0 flex-col overflow-hidden rounded-2xl border text-left transition";

  return (
    <div className="flex flex-col gap-3">
      <div className="ps-folder-strip -mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
        <button
          type="button"
          onClick={() => onSelect(null)}
          className={`${tile} ${active == null ? "border-gold ring-2 ring-gold/40" : "border-border"}`}
        >
          <div className="h-24 w-full">
            <Collage
              folder={{
                name: "All",
                count: places.length,
                covers: places.slice(0, 4),
              }}
            />
          </div>
          <div className="bg-panel px-3 py-2">
            <p className="text-sm font-semibold">✦ All places</p>
            <p className="text-xs text-muted">{places.length} on the list</p>
          </div>
        </button>
        {folders.map((f) => (
          <button
            key={f.name}
            type="button"
            onClick={() => {
              onSelect(f.name);
              setRenaming(false);
              setError(null);
            }}
            className={`${tile} ${active === f.name ? "border-gold ring-2 ring-gold/40" : "border-border"}`}
          >
            <div className="h-24 w-full">
              <Collage folder={f} />
            </div>
            <div className="bg-panel px-3 py-2">
              <p className="truncate text-sm font-semibold">
                {folderIcon(f.name)} {f.name}
              </p>
              <p className="text-xs text-muted">
                {f.count
                  ? `${f.count} place${f.count === 1 ? "" : "s"}`
                  : "Empty"}
              </p>
            </div>
          </button>
        ))}
        {creating ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              create(draft);
            }}
            className={`${tile} justify-center gap-2 border-dashed border-gold-border bg-panel p-3`}
          >
            <input
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Folder name"
              aria-label="New folder name"
              className="min-h-[36px] w-full rounded-lg border border-border-strong bg-field px-2 text-sm"
            />
            <div className="flex gap-1.5">
              <button
                type="submit"
                className="flex-1 rounded-full bg-gold px-2 py-1 text-xs font-semibold text-bg"
              >
                Create
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreating(false);
                  setError(null);
                }}
                className="rounded-full px-2 py-1 text-xs text-muted hover:text-text"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => {
              setCreating(true);
              setDraft("");
              setRenaming(false);
            }}
            className={`${tile} items-center justify-center gap-1 border-dashed border-border-strong bg-panel/50 py-6 text-muted hover:border-gold hover:text-text`}
          >
            <span className="text-3xl leading-none">＋</span>
            <span className="text-sm font-semibold">New folder</span>
          </button>
        )}
      </div>

      {creating && unusedSuggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
          Quick add:
          {unusedSuggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => create(s)}
              className="rounded-full border border-border-strong px-2.5 py-1 hover:border-gold hover:text-text"
            >
              {folderIcon(s)} {s}
            </button>
          ))}
        </div>
      )}

      {current && current.name !== UNSORTED && (
        <div className="mj-fade-in flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-panel px-4 py-3">
          {renaming ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                rename();
              }}
              className="flex flex-1 flex-wrap items-center gap-2"
            >
              <input
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                aria-label="Folder name"
                className="min-h-[38px] min-w-[180px] flex-1 rounded-lg border border-border-strong bg-field px-3 text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="rounded-full bg-gold px-4 py-1.5 text-sm font-semibold text-bg disabled:opacity-60"
              >
                {busy ? "Saving…" : "Save name"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRenaming(false);
                  setError(null);
                }}
                className="text-sm text-muted hover:text-text"
              >
                Cancel
              </button>
            </form>
          ) : (
            <>
              <h3 className="flex-1 font-serif text-2xl font-semibold">
                {folderIcon(current.name)} {current.name}
                <span className="ml-2 text-sm font-normal text-muted">
                  {current.count} place{current.count === 1 ? "" : "s"}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setDraft(current.name);
                  setRenaming(true);
                  setCreating(false);
                  setError(null);
                }}
                className="rounded-full border border-border-strong px-3.5 py-1.5 text-sm font-medium hover:bg-bg"
              >
                ✎ Rename
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={removeFolder}
                className="rounded-full border border-border-strong px-3.5 py-1.5 text-sm font-medium text-neg hover:bg-bg disabled:opacity-60"
              >
                Delete folder
              </button>
            </>
          )}
        </div>
      )}
      {error && <p className="text-sm text-neg">{error}</p>}
    </div>
  );
}

/** Small select used in the trip form and the detail drawer. */
export function FolderSelect({
  value,
  names,
  onChange,
  className,
}: {
  value: string | null;
  names: string[];
  onChange: (folder: string | null) => void;
  className?: string;
}) {
  const options = value && !names.includes(value) ? [value, ...names] : names;
  return (
    <select
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
      className={className}
    >
      <option value="">{UNSORTED}</option>
      {options.map((n) => (
        <option key={n} value={n}>
          {folderIcon(n)} {n}
        </option>
      ))}
    </select>
  );
}
