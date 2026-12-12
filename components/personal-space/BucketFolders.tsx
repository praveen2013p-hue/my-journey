"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { LifeEntryRow } from "@/lib/db/schema-types";
import { destinationGradient } from "@/lib/personal-space/travel";
import {
  FOLDER_SUGGESTIONS,
  UNSORTED,
  childFolders,
  cleanFolderName,
  displayPath,
  folderNameProblem,
  folderOf,
  inFolder,
  isWithin,
  joinPath,
  leafName,
  moveTargets,
  parentOf,
  pathParts,
  rebasePath,
  samePath,
  type BucketFolder,
} from "@/lib/personal-space/bucket-folders";
import { undoableDelete } from "@/lib/toast";

const FOLDER_ICONS: Record<string, string> = {
  india: "🇮🇳",
  europe: "🏰",
  adventure: "🪂",
  trek: "🥾",
  treks: "🥾",
  trekking: "🥾",
  beaches: "🏖",
  beach: "🏖",
  mountains: "🏔",
  himalaya: "🏔",
  himalayas: "🏔",
  unsorted: "🗂",
};

export function folderIcon(name: string): string {
  return FOLDER_ICONS[leafName(name).toLowerCase()] ?? "📁";
}

async function patchFolder(ids: string[], folder: string | null) {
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
  await patchFolder([id], folder);
}

/**
 * Re-file every entry inside folder `from` so it sits under `to` instead
 * (rename / move), or one level up when `to` is null (delete). Entries
 * deeper inside keep their sub-folders.
 */
async function rebaseEntries(
  entries: LifeEntryRow[],
  from: string,
  to: string | null,
) {
  const byTarget = new Map<string, string[]>();
  for (const e of entries) {
    const cur = folderOf(e);
    if (!isWithin(cur, from)) continue;
    const next = rebasePath(cur!, from, to) ?? "";
    byTarget.set(next, [...(byTarget.get(next) ?? []), e.id]);
  }
  await Promise.all(
    [...byTarget.entries()].map(([target, ids]) =>
      patchFolder(ids, target || null),
    ),
  );
}

function Collage({ folder }: { folder: BucketFolder }) {
  const cells = folder.covers.slice(0, 4);
  if (cells.length === 0) {
    return (
      <div
        className="flex h-full w-full items-center justify-center text-5xl"
        style={{ background: destinationGradient(folder.path) }}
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
            <span className="truncate text-[11px] font-semibold text-white/85">
              {p.location ?? p.title}
            </span>
          </div>
        ),
      )}
    </div>
  );
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/**
 * Nested folder browser shown above the bucket list and the upcoming
 * trips. A breadcrumb (All › India › Kerala) shows where you are; tiles
 * are the folders one level down plus "+ New folder" (made inside the
 * open folder). The open folder has a header to plan a trip or add a
 * place right there, make a sub-folder, rename, move or delete it.
 */
export function BucketFolders({
  entries,
  kindOf,
  allPaths,
  active,
  createRequest,
  onSelect,
  onSavedChange,
  onAddTrip,
  onAddPlace,
}: {
  /** Every travel entry (trips and places, all tabs). */
  entries: LifeEntryRow[];
  /** Planned trip, bucket-list place, or a trip already taken. */
  kindOf: (e: LifeEntryRow) => EntryKind;
  allPaths: string[];
  active: string | null;
  /** Bumped by the page's "Make a destination folder" button. */
  createRequest: number;
  onSelect: (folder: string | null) => void;
  onSavedChange: (fn: (cur: string[]) => string[]) => void;
  onAddTrip: (folder: string | null) => void;
  onAddPlace: (folder: string | null) => void;
}) {
  const places = entries;
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "create" | "rename" | "move">(
    "idle",
  );
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The hero button asks for the create form at the top level.
  useEffect(() => {
    if (createRequest > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMode("create");
      setDraft("");
      setError(null);
    }
  }, [createRequest]);

  const parent = active;
  const tiles = childFolders(places, allPaths, parent).filter(
    (f) => f.path !== UNSORTED,
  );
  const siblingNames = (of: string | null) =>
    childFolders([], allPaths, of).map((f) => f.name);
  const crumbs = pathParts(active);
  const inside = parent ? places.filter((e) => isWithin(folderOf(e), parent)) : [];
  const counts = countKinds(inside, kindOf);
  const budget = inside
    .filter((e) => kindOf(e) !== "past")
    .reduce((sum, e) => sum + (e.cost ?? 0), 0);
  const nextTrip = inside
    .filter((e) => kindOf(e) === "trip" && e.start_date)
    .sort((a, b) => (a.start_date ?? "").localeCompare(b.start_date ?? ""))[0];
  const subCount = parent
    ? allPaths.filter(
        (p) =>
          pathParts(p).length === pathParts(parent).length + 1 &&
          isWithin(p, parent),
      ).length
    : 0;
  const topLevel = parent == null;
  const unusedSuggestions = topLevel
    ? FOLDER_SUGGESTIONS.filter(
        (s) => !siblingNames(null).some((n) => n.toLowerCase() === s.toLowerCase()),
      )
    : [];

  function reset() {
    setMode("idle");
    setDraft("");
    setError(null);
  }

  function create(raw: string) {
    const problem = folderNameProblem(raw, siblingNames(parent), undefined, topLevel);
    if (problem) {
      setError(problem);
      return;
    }
    const path = joinPath(parent, cleanFolderName(raw));
    onSavedChange((cur) => [...cur, path]);
    onSelect(path);
    reset();
  }

  async function rebase(from: string, to: string | null, savedFn: (cur: string[]) => string[]) {
    setBusy(true);
    setError(null);
    try {
      await rebaseEntries(entries, from, to);
      onSavedChange(savedFn);
      onSelect(to ?? parentOf(from));
      reset();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  function rename() {
    if (!parent) return;
    const up = parentOf(parent);
    const problem = folderNameProblem(draft, siblingNames(up), leafName(parent), up == null);
    if (problem) {
      setError(problem);
      return;
    }
    const to = joinPath(up, cleanFolderName(draft));
    rebase(parent, to, (cur) => [
      ...cur
        .map((s) => rebasePath(s, parent, to))
        .filter((s): s is string => Boolean(s)),
      to,
    ]);
  }

  function move(target: string) {
    if (!parent) return;
    const into = target === "" ? null : target;
    const name = leafName(parent);
    if (samePath(into, parentOf(parent))) {
      reset();
      return;
    }
    const problem = folderNameProblem(name, siblingNames(into), undefined, into == null);
    if (problem) {
      setError(`Can't move: ${problem.toLowerCase()}`);
      return;
    }
    const to = joinPath(into, name);
    rebase(parent, to, (cur) => [
      ...cur
        .map((s) => rebasePath(s, parent, to))
        .filter((s): s is string => Boolean(s)),
      to,
    ]);
  }

  async function removeFolder() {
    if (!parent) return;
    const n = inCount(entries, parent);
    const up = parentOf(parent);
    const where = up ? displayPath(up) : "the top level";
    const msg =
      n || subCount
        ? `Deleting the folder "${leafName(parent)}". Nothing inside is lost: its ${plural(n, "place")}${subCount ? ` and ${plural(subCount, "folder")}` : ""} move up to ${where}.`
        : `Deleting the empty folder "${leafName(parent)}"`;
    if (!(await undoableDelete(msg))) return;
    rebase(parent, null, (cur) =>
      cur
        .filter((s) => !samePath(s, parent))
        .map((s) => rebasePath(s, parent, null))
        .filter((s): s is string => Boolean(s)),
    );
  }

  const tile =
    "ps-folder-tile group relative flex w-40 shrink-0 flex-col overflow-hidden rounded-2xl border text-left transition";
  const pill =
    "rounded-full border border-border-strong px-3.5 py-1.5 text-sm font-medium hover:bg-bg disabled:opacity-60";

  return (
    <div className="flex flex-col gap-3">
      {/* Breadcrumb */}
      <nav
        aria-label="Folder path"
        className="flex flex-wrap items-center gap-1 text-sm"
      >
        <button
          type="button"
          onClick={() => {
            onSelect(null);
            reset();
          }}
          className={`rounded-full px-2.5 py-1 ${active == null ? "bg-gold/15 font-semibold text-gold-light" : "text-muted hover:text-text"}`}
        >
          🧭 All destinations
        </button>
        {crumbs.map((seg, i) => {
          const path = crumbs.slice(0, i + 1).join("/");
          const last = i === crumbs.length - 1;
          return (
            <span key={path} className="flex items-center gap-1">
              <span className="text-muted">›</span>
              <button
                type="button"
                onClick={() => {
                  onSelect(path);
                  reset();
                }}
                aria-current={last ? "page" : undefined}
                className={`max-w-[11rem] truncate rounded-full px-2.5 py-1 ${last ? "bg-gold/15 font-semibold text-gold-light" : "text-muted hover:text-text"}`}
              >
                {folderIcon(seg)} {seg}
              </button>
            </span>
          );
        })}
      </nav>

      {/* Open folder header */}
      {parent && (
        <div className="mj-fade-in flex flex-col gap-3 rounded-2xl border border-border bg-panel px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="min-w-0 basis-full font-serif text-2xl font-semibold sm:basis-auto sm:flex-1">
              <span className="break-words">
                {folderIcon(parent)} {leafName(parent)}
              </span>
              <span className="mt-0.5 block font-sans text-sm font-normal text-muted sm:ml-2 sm:mt-0 sm:inline">
                {kindSummary(counts, subCount) || "Empty so far: start planning below"}
              </span>
            </h3>
            <button
              type="button"
              onClick={() => onAddTrip(parent)}
              className="flex-1 whitespace-nowrap rounded-full sm:flex-none border border-gold bg-gold px-3.5 py-1.5 text-sm font-semibold text-bg hover:bg-gold-hover"
            >
              + Plan a trip here
            </button>
            <button
              type="button"
              onClick={() => onAddPlace(parent)}
              className={`${pill} flex-1 whitespace-nowrap sm:flex-none`}
            >
              ✦ Add a place here
            </button>
          </div>
          {inside.length > 0 && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ["Trips planned", String(counts.trip)],
                ["Places to see", String(counts.place)],
                ["Budget", budget ? `₹${Math.round(budget).toLocaleString("en-IN")}` : "—"],
                [
                  "Next trip",
                  nextTrip?.start_date
                    ? new Date(`${nextTrip.start_date}T00:00:00`).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })
                    : "Not set",
                ],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl border border-border bg-bg/60 px-3 py-2">
                  <p className="text-[11px] uppercase tracking-wider text-muted">{k}</p>
                  <p className="mt-0.5 text-sm font-semibold">{v}</p>
                </div>
              ))}
            </div>
          )}
          {mode === "rename" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                rename();
              }}
              className="flex flex-wrap items-center gap-2"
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
              <button type="button" onClick={reset} className="text-sm text-muted hover:text-text">
                Cancel
              </button>
            </form>
          ) : mode === "move" ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted">Move into</span>
              <select
                autoFocus
                defaultValue={parentOf(parent) ?? ""}
                disabled={busy}
                onChange={(e) => move(e.target.value)}
                aria-label="Move folder into"
                className="min-h-[38px] min-w-[180px] flex-1 rounded-lg border border-border-strong bg-field px-3 text-sm"
              >
                <option value="">Top level</option>
                {moveTargets(allPaths, parent).map((p) => (
                  <option key={p} value={p}>
                    {"  ".repeat(pathParts(p).length - 1)}
                    {folderIcon(p)} {leafName(p)}
                  </option>
                ))}
              </select>
              {busy && <span className="text-xs text-muted">Moving…</span>}
              <button type="button" onClick={reset} className="text-sm text-muted hover:text-text">
                Cancel
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMode("create");
                  setDraft("");
                  setError(null);
                }}
                className={pill}
              >
                📁 New folder inside
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraft(leafName(parent));
                  setMode("rename");
                  setError(null);
                }}
                className={pill}
              >
                ✎ Rename
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("move");
                  setError(null);
                }}
                className={pill}
              >
                ↗ Move
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={removeFolder}
                className={`${pill} text-neg`}
              >
                Delete folder
              </button>
            </div>
          )}
        </div>
      )}

      {/* No destinations yet: one big, clear starting point. */}
      {parent == null && tiles.length === 0 && mode !== "create" && (
        <button
          type="button"
          onClick={() => {
            setMode("create");
            setDraft("");
            setError(null);
          }}
          className="ps-folder-tile flex flex-col items-center gap-2 rounded-2xl border border-dashed border-gold-border bg-panel/60 px-6 py-10 text-center hover:border-gold"
        >
          <span className="text-4xl" aria-hidden="true">🗺️</span>
          <span className="font-serif text-2xl font-semibold">Make a destination folder</span>
          <span className="max-w-md text-sm text-muted">
            One folder per destination (India, Europe, Trek…). Inside it, plan
            trips day by day, collect places, links and budget, and add more
            folders (India › Kerala › Munnar).
          </span>
        </button>
      )}

      {/* Folder tiles one level down */}
      {(parent != null || tiles.length > 0 || mode === "create") && (
        <div className="ps-folder-strip -mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
          {tiles.map((f) => (
            <button
              key={f.path}
              type="button"
              onClick={() => {
                onSelect(f.path);
                reset();
              }}
              className={`${tile} border-border`}
            >
              <div className="h-24 w-full">
                <Collage folder={f} />
              </div>
              <div className="bg-panel px-3 py-2">
                <p className="truncate text-sm font-semibold">
                  {folderIcon(f.name)} {f.name}
                </p>
                <p className="truncate text-xs text-muted">
                  {kindSummary(
                    countKinds(inFolder(places, f.path), kindOf),
                    f.subfolders,
                  ) || "Empty"}
                </p>
              </div>
            </button>
          ))}
          {mode === "create" ? (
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
                placeholder={parent ? `Folder in ${leafName(parent)}` : "Destination, e.g. India"}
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
                  onClick={reset}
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
                setMode("create");
                setDraft("");
                setError(null);
              }}
              className={`${tile} items-center justify-center gap-1 border-dashed border-border-strong bg-panel/50 py-6 text-muted hover:border-gold hover:text-text`}
            >
              <span className="text-3xl leading-none">＋</span>
              <span className="px-2 text-center text-sm font-semibold">
                {parent ? "New folder inside" : "Make a destination folder"}
              </span>
            </button>
          )}
        </div>
      )}

      {mode === "create" && unusedSuggestions.length > 0 && (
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
      {error && <p className="text-sm text-neg">{error}</p>}
    </div>
  );
}

export type EntryKind = "trip" | "place" | "past";

function countKinds(list: LifeEntryRow[], kindOf: (e: LifeEntryRow) => EntryKind) {
  const c = { trip: 0, place: 0, past: 0 };
  for (const e of list) c[kindOf(e)]++;
  return c;
}

function kindSummary(c: Record<EntryKind, number>, folders: number): string {
  return [
    c.trip ? plural(c.trip, "trip") : null,
    c.place ? plural(c.place, "place") : null,
    c.past ? `${c.past} visited` : null,
    folders ? plural(folders, "folder") : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function inCount(list: LifeEntryRow[], path: string): number {
  return list.filter((e) => isWithin(folderOf(e), path)).length;
}

/** Folder picker used in the trip form and the detail drawer, nested. */
export function FolderSelect({
  value,
  paths,
  onChange,
  className,
}: {
  value: string | null;
  paths: string[];
  onChange: (folder: string | null) => void;
  className?: string;
}) {
  const options =
    value && !paths.some((p) => samePath(p, value))
      ? [...paths, value].sort((a, b) => a.localeCompare(b))
      : paths;
  const selected = value ? (options.find((p) => samePath(p, value)) ?? value) : "";
  return (
    <select
      value={selected}
      onChange={(e) => onChange(e.target.value || null)}
      className={className}
    >
      <option value="">{UNSORTED}</option>
      {options.map((p) => (
        <option key={p} value={p} title={displayPath(p)}>
          {"   ".repeat(pathParts(p).length - 1)}
          {pathParts(p).length > 1 ? "↳ " : ""}
          {folderIcon(p)} {leafName(p)}
        </option>
      ))}
    </select>
  );
}
