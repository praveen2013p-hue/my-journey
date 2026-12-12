import type { LifeEntryRow } from "@/lib/db/schema-types";

/*
 * Travel folders, nested to any depth (India > Kerala > Munnar, Trek >
 * Himalaya...). Used by both the bucket list and planned trips.
 *
 * A place's folder is its life_entries.category_tag holding the folder
 * PATH, segments joined with "/" ("India/Kerala"). A one-level tag from
 * before nesting ("India") is simply a top-level path, so old data keeps
 * working and no migration is needed. Folder names can't contain "/".
 *
 * A freshly created folder with nothing in it yet only exists in this
 * browser (localStorage, as paths) until the first place is moved in.
 */

const FOLDER_STORAGE_KEY = "mj-bucket-folders";
export const SEP = "/";
export const UNSORTED = "Unsorted";
export const FOLDER_SUGGESTIONS = [
  "India",
  "Europe",
  "Adventure",
  "Trekking",
  "Beaches",
  "Mountains",
];

export interface BucketFolder {
  /** Full path, e.g. "India/Kerala". For the Unsorted tile: UNSORTED. */
  path: string;
  /** Last segment, e.g. "Kerala". */
  name: string;
  /** Places/trips in this folder and every folder inside it. */
  count: number;
  /** Folders directly inside this one. */
  subfolders: number;
  /** Up to 4 places, used for the photo collage on the folder tile. */
  covers: LifeEntryRow[];
}

/** One folder name (no slashes, single spaces, max 40 chars). */
export function cleanFolderName(raw: string): string {
  return raw.replace(/\//g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
}

export function pathParts(path: string | null | undefined): string[] {
  if (!path) return [];
  return path
    .split(SEP)
    .map((p) => p.replace(/\s+/g, " ").trim().slice(0, 40))
    .filter(Boolean);
}

export function cleanPath(raw: string | null | undefined): string {
  return pathParts(raw).join(SEP);
}

export function joinPath(parent: string | null, name: string): string {
  return cleanPath(parent ? `${parent}${SEP}${name}` : name);
}

export function parentOf(path: string): string | null {
  const parts = pathParts(path);
  return parts.length > 1 ? parts.slice(0, -1).join(SEP) : null;
}

export function leafName(path: string): string {
  const parts = pathParts(path);
  return parts[parts.length - 1] ?? "";
}

/** "India › Kerala › Munnar" for showing a path to a person. */
export function displayPath(path: string): string {
  return pathParts(path).join(" › ");
}

export function folderOf(e: Pick<LifeEntryRow, "category_tag">): string | null {
  return cleanPath(e.category_tag) || null;
}

function sameName(a: string, b: string): boolean {
  return a.localeCompare(b, undefined, { sensitivity: "accent" }) === 0;
}

export function samePath(a: string | null, b: string | null): boolean {
  const pa = pathParts(a);
  const pb = pathParts(b);
  return pa.length === pb.length && pa.every((p, i) => sameName(p, pb[i]));
}

/** True when `path` is `ancestor` itself or somewhere inside it. */
export function isWithin(path: string | null, ancestor: string): boolean {
  const p = pathParts(path);
  const a = pathParts(ancestor);
  if (!a.length || p.length < a.length) return false;
  return a.every((seg, i) => sameName(seg, p[i]));
}

/**
 * Every folder path that exists: from places (and each of their parent
 * folders) and from saved empty folders. Case differences merge, keeping
 * the first spelling seen. Sorted A-Z by path.
 */
export function allFolderPaths(
  places: LifeEntryRow[],
  saved: string[],
): string[] {
  const out: string[] = [];
  const add = (raw: string | null) => {
    const parts = pathParts(raw);
    for (let i = 1; i <= parts.length; i++) {
      // Reuse the existing spelling of the parent so case variants nest.
      const parent = i > 1 ? out.find((o) => samePath(o, parts.slice(0, i - 1).join(SEP))) : null;
      const candidate = parent ? `${parent}${SEP}${parts[i - 1]}` : parts.slice(0, i).join(SEP);
      if (!out.some((o) => samePath(o, candidate))) out.push(candidate);
    }
  };
  for (const p of places) add(folderOf(p));
  for (const s of saved) {
    const parts = pathParts(s);
    if (parts.length === 1 && sameName(parts[0], UNSORTED)) continue;
    add(s);
  }
  return out.sort((a, b) => a.localeCompare(b));
}

/** The canonical spelling of `path` among `all`, or `path` cleaned. */
export function canonicalPath(path: string, all: string[]): string {
  return all.find((p) => samePath(p, path)) ?? cleanPath(path);
}

export function inFolder(
  places: LifeEntryRow[],
  folder: string,
): LifeEntryRow[] {
  if (folder === UNSORTED) return places.filter((p) => !folderOf(p));
  return places.filter((p) => isWithin(folderOf(p), folder));
}

/**
 * Folder tiles directly inside `parent` (null = top level). Counts are
 * taken from `places` (the current tab's places), the folder structure
 * from `allPaths`. Order: folders with places (biggest first, then A-Z),
 * then empty ones (A-Z). At the top level an "Unsorted" tile comes last
 * when some places have no folder.
 */
export function childFolders(
  places: LifeEntryRow[],
  allPaths: string[],
  parent: string | null,
): BucketFolder[] {
  const depth = pathParts(parent).length + 1;
  const kids = allPaths.filter(
    (p) =>
      pathParts(p).length === depth &&
      (parent == null || isWithin(p, parent)),
  );
  const tiles = kids.map((path) => {
    const inside = inFolder(places, path);
    return {
      path,
      name: leafName(path),
      count: inside.length,
      subfolders: allPaths.filter(
        (p) => pathParts(p).length === depth + 1 && isWithin(p, path),
      ).length,
      covers: inside.slice(0, 4),
    };
  });
  const filled = tiles
    .filter((t) => t.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const empty = tiles
    .filter((t) => t.count === 0)
    .sort((a, b) => a.name.localeCompare(b.name));
  const out = [...filled, ...empty];
  if (parent == null) {
    const unsorted = places.filter((p) => !folderOf(p));
    if (unsorted.length) {
      out.push({
        path: UNSORTED,
        name: UNSORTED,
        count: unsorted.length,
        subfolders: 0,
        covers: unsorted.slice(0, 4),
      });
    }
  }
  return out;
}

/** Top-level folders, kept for callers that only want one level. */
export function bucketFolders(
  places: LifeEntryRow[],
  saved: string[],
): BucketFolder[] {
  return childFolders(places, allFolderPaths(places, saved), null);
}

/**
 * Where a path goes when the folder `from` is renamed or moved to `to`:
 * "India/Kerala/Munnar" with from "India/Kerala", to "South India/Kerala"
 * becomes "South India/Kerala/Munnar". Paths outside `from` are returned
 * unchanged. `to` = null removes the folder level (used by delete:
 * everything inside moves up one level).
 */
export function rebasePath(
  path: string,
  from: string,
  to: string | null,
): string | null {
  if (!isWithin(path, from)) return path;
  const rest = pathParts(path).slice(pathParts(from).length);
  const base = to == null ? pathParts(parentOf(from)) : pathParts(to);
  const next = [...base, ...rest].join(SEP);
  return next || null;
}

/** Problem with `name` as a folder inside a parent, or null when fine. */
export function folderNameProblem(
  name: string,
  siblings: string[],
  current?: string,
  topLevel = true,
): string | null {
  if (name.includes(SEP)) return 'A folder name can\'t contain "/".';
  const n = cleanFolderName(name);
  if (!n) return "Give the folder a name.";
  if (topLevel && sameName(n, UNSORTED))
    return `"${UNSORTED}" is kept for places with no folder.`;
  if (
    siblings.some((e) => sameName(e, n) && !(current && sameName(e, current)))
  ) {
    return "A folder with that name already exists here.";
  }
  return null;
}

/** Folders a folder can move into: anywhere except itself or inside itself. */
export function moveTargets(allPaths: string[], folder: string): string[] {
  return allPaths.filter((p) => !isWithin(p, folder));
}

export function readSavedFolders(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(
      window.localStorage.getItem(FOLDER_STORAGE_KEY) ?? "[]",
    );
    return Array.isArray(raw)
      ? raw.filter((x): x is string => typeof x === "string")
      : [];
  } catch {
    return [];
  }
}

export function writeSavedFolders(names: string[]): void {
  try {
    window.localStorage.setItem(FOLDER_STORAGE_KEY, JSON.stringify(names));
  } catch {
    // Private mode or full storage: folders still work for places that have one.
  }
}
