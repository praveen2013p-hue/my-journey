/**
 * Saved links for an entry (e.g. a trip or bucket-list place), kept in the
 * existing `life_entries.link` text column so no migration is needed: one
 * link per line as "Title | https://url". A plain URL on its own line (the
 * older single-link shape) still reads fine.
 */

export interface SavedLink {
  title: string;
  url: string;
}

/** Only http(s) URLs are ever rendered as links. */
export function isSafeUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Adds https:// to a bare domain like "booking.com/x". */
export function normaliseUrl(raw: string): string {
  const t = raw.trim();
  if (!t) return t;
  return /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`;
}

export function parseLinks(value: string | null | undefined): SavedLink[] {
  if (!value) return [];
  const out: SavedLink[] = [];
  for (const raw of value.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const bar = line.lastIndexOf(" | ");
    const url = (bar >= 0 ? line.slice(bar + 3) : line).trim();
    if (!isSafeUrl(url)) continue;
    const title = bar >= 0 ? line.slice(0, bar).trim() : "";
    out.push({ title: title || hostOf(url), url });
  }
  return out;
}

export function serializeLinks(links: SavedLink[]): string | null {
  const lines = links
    .filter((l) => isSafeUrl(l.url))
    .map((l) => `${l.title.replace(/\s*\|\s*/g, " - ").replace(/\r?\n/g, " ").trim() || hostOf(l.url)} | ${l.url}`);
  return lines.length ? lines.join("\n") : null;
}
