/**
 * Real book covers for the Books library (direct ask: "have the original
 * book cover on the shelves"). Covers are looked up in the browser from two
 * free, key-less sources - Open Library first, Google Books as a fallback -
 * and the one the user keeps is saved on the book as `cover_url`.
 *
 * Only the title and author of a book being looked up leave the app, and
 * only when the user adds a book or asks for covers. Pure parsing helpers
 * are exported for tests; `findCovers` is the only function with I/O.
 */

export interface CoverCandidate {
  /** Small image for pickers and shelves. */
  url: string;
  source: "openlibrary" | "google";
}

const MAX_URL = 600;

/** Only plain https image links are stored (http is upgraded); anything else is rejected. */
export function normaliseCoverUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_URL) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol === "http:") url.protocol = "https:";
  if (url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  return url.toString();
}

/** A larger version of a stored cover for the open-book view, where the source offers one. */
export function largeCoverUrl(url: string): string {
  if (url.startsWith("https://covers.openlibrary.org/"))
    return url.replace(/-[SM]\.jpg$/, "-L.jpg");
  return url;
}

interface OpenLibraryDoc {
  cover_i?: number;
}

export function parseOpenLibrary(json: unknown): CoverCandidate[] {
  const docs = (json as { docs?: OpenLibraryDoc[] } | null)?.docs;
  if (!Array.isArray(docs)) return [];
  const ids = new Set<number>();
  for (const d of docs)
    if (typeof d?.cover_i === "number" && d.cover_i > 0) ids.add(d.cover_i);
  return [...ids].map((id) => ({
    url: `https://covers.openlibrary.org/b/id/${id}-M.jpg`,
    source: "openlibrary",
  }));
}

interface GoogleVolume {
  volumeInfo?: { imageLinks?: { thumbnail?: string; smallThumbnail?: string } };
}

export function parseGoogleBooks(json: unknown): CoverCandidate[] {
  const items = (json as { items?: GoogleVolume[] } | null)?.items;
  if (!Array.isArray(items)) return [];
  const out: CoverCandidate[] = [];
  for (const item of items) {
    const raw =
      item?.volumeInfo?.imageLinks?.thumbnail ??
      item?.volumeInfo?.imageLinks?.smallThumbnail;
    // "&edge=curl" draws a fake page curl on the image; drop it.
    const url = normaliseCoverUrl(raw?.replace(/&edge=curl/g, ""));
    if (url && !out.some((c) => c.url === url))
      out.push({ url, source: "google" });
  }
  return out;
}

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  try {
    const res = await fetch(url, { signal, referrerPolicy: "no-referrer" });
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err;
    return null;
  }
}

/**
 * Up to `limit` cover candidates for a book, best first. Open Library is
 * asked first; Google Books fills in when it has fewer than `limit`.
 * Never throws for network trouble - an empty list means "no cover found".
 */
export async function findCovers(
  title: string,
  author: string | null,
  { limit = 6, signal }: { limit?: number; signal?: AbortSignal } = {},
): Promise<CoverCandidate[]> {
  const t = title.trim();
  if (t.length < 2) return [];
  const a = author?.trim() ?? "";

  const ol = new URL("https://openlibrary.org/search.json");
  ol.searchParams.set("title", t);
  if (a) ol.searchParams.set("author", a);
  ol.searchParams.set("fields", "cover_i");
  ol.searchParams.set("limit", "12");
  let found = parseOpenLibrary(await getJson(ol.toString(), signal));

  if (found.length < limit) {
    const g = new URL("https://www.googleapis.com/books/v1/volumes");
    g.searchParams.set("q", `intitle:${t}${a ? ` inauthor:${a}` : ""}`);
    g.searchParams.set("maxResults", "8");
    g.searchParams.set("printType", "books");
    const extra = parseGoogleBooks(await getJson(g.toString(), signal));
    found = [
      ...found,
      ...extra.filter((c) => !found.some((f) => f.url === c.url)),
    ];
  }
  return found.slice(0, limit);
}
