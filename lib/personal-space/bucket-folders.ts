import type { LifeEntryRow } from "@/lib/db/schema-types";

/*
 * Bucket-list folders (India, Europe, Adventure, Trekking...).
 * A place's folder is its life_entries.category_tag, which travel rows
 * never used before, so no migration is needed. A freshly created folder
 * with nothing in it yet only exists in this browser (localStorage) until
 * the first place is moved into it.
 */

export const FOLDER_STORAGE_KEY = "mj-bucket-folders";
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
  name: string;
  count: number;
  /** Up to 4 places, used for the photo collage on the folder tile. */
  covers: LifeEntryRow[];
}

export function cleanFolderName(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, 40);
}

export function folderOf(e: Pick<LifeEntryRow, "category_tag">): string | null {
  const name = cleanFolderName(e.category_tag ?? "");
  return name || null;
}

function sameName(a: string, b: string): boolean {
  return a.localeCompare(b, undefined, { sensitivity: "accent" }) === 0;
}

/**
 * Every folder, in the order: folders with places (biggest first, then
 * A-Z), then empty saved folders (A-Z). Places with no folder are counted
 * under "Unsorted", which comes last and only when it has places.
 */
export function bucketFolders(
  places: LifeEntryRow[],
  saved: string[],
): BucketFolder[] {
  const map = new Map<string, BucketFolder>();
  let unsorted: BucketFolder | null = null;
  for (const p of places) {
    const name = folderOf(p);
    if (!name) {
      unsorted ??= { name: UNSORTED, count: 0, covers: [] };
      unsorted.count++;
      if (unsorted.covers.length < 4) unsorted.covers.push(p);
      continue;
    }
    const key = [...map.keys()].find((k) => sameName(k, name)) ?? name;
    const f = map.get(key) ?? { name: key, count: 0, covers: [] };
    f.count++;
    if (f.covers.length < 4) f.covers.push(p);
    map.set(key, f);
  }
  const filled = [...map.values()].sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name),
  );
  const empty = saved
    .map(cleanFolderName)
    .filter((n) => n && !sameName(n, UNSORTED))
    .filter((n) => ![...map.keys()].some((k) => sameName(k, n)))
    .filter((n, i, all) => all.findIndex((m) => sameName(m, n)) === i)
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({ name, count: 0, covers: [] }));
  return [...filled, ...empty, ...(unsorted ? [unsorted] : [])];
}

export function inFolder(
  places: LifeEntryRow[],
  folder: string,
): LifeEntryRow[] {
  if (folder === UNSORTED) return places.filter((p) => !folderOf(p));
  return places.filter((p) => {
    const f = folderOf(p);
    return f != null && sameName(f, folder);
  });
}

/** True when `name` can be used for a new folder or a rename. */
export function folderNameProblem(
  name: string,
  existing: string[],
  current?: string,
): string | null {
  const n = cleanFolderName(name);
  if (!n) return "Give the folder a name.";
  if (sameName(n, UNSORTED))
    return `"${UNSORTED}" is kept for places with no folder.`;
  if (
    existing.some((e) => sameName(e, n) && !(current && sameName(e, current)))
  ) {
    return "A folder with that name already exists.";
  }
  return null;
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
