/**
 * Pure helpers for the Journal (blog) tab of Personal Space - reading
 * time, excerpts, the archive tree and a tiny Markdown subset. No I/O, so
 * all of it is unit-testable.
 *
 * Posts are stored as `life_entries` rows with category 'life' (title =
 * post title, note = body, category_tag = label, photo_url = cover). No
 * new table, so no migration is needed for this first version.
 */

const WORDS_PER_MINUTE = 220;

export function wordCount(text: string | null | undefined): number {
  if (!text) return 0;
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.length;
}

/** Whole minutes, never below 1 for a post that has any words. */
export function readingMinutes(text: string | null | undefined): number {
  const words = wordCount(text);
  if (words === 0) return 0;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

/** Plain-text preview: Markdown markers stripped, cut on a word boundary. */
export function excerpt(text: string | null | undefined, maxChars = 180): string {
  if (!text) return "";
  const plain = text
    .replace(/^#{1,3}\s+/gm, "")
    .replace(/^>\s?/gm, "")
    .replace(/^[-*]\s+/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= maxChars) return plain;
  const cut = plain.slice(0, maxChars);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > maxChars * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export interface ArchiveMonth {
  /** 0-11 */
  month: number;
  count: number;
}
export interface ArchiveYear {
  year: number;
  count: number;
  months: ArchiveMonth[];
}

/** Blogspot-style "Blog Archive": newest year first, newest month first. */
export function buildArchive(dates: string[]): ArchiveYear[] {
  const byYear = new Map<number, Map<number, number>>();
  for (const iso of dates) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) continue;
    const y = d.getFullYear();
    const m = d.getMonth();
    const months = byYear.get(y) ?? new Map<number, number>();
    months.set(m, (months.get(m) ?? 0) + 1);
    byYear.set(y, months);
  }
  return [...byYear.entries()]
    .sort(([a], [b]) => b - a)
    .map(([year, months]) => {
      const list = [...months.entries()].sort(([a], [b]) => b - a).map(([month, count]) => ({ month, count }));
      return { year, count: list.reduce((s, m) => s + m.count, 0), months: list };
    });
}

/** Label -> post count, most used first, then alphabetical. */
export function labelCounts(labels: Array<string | null | undefined>): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const l of labels) {
    if (!l) continue;
    counts.set(l, (counts.get(l) ?? 0) + 1);
  }
  return [...counts.entries()].sort(([a, x], [b, y]) => y - x || a.localeCompare(b));
}

export type InlineSpan = { kind: "text" | "bold" | "italic"; text: string };
export type MarkdownBlock =
  | { kind: "h2" | "h3" | "p" | "quote"; spans: InlineSpan[] }
  | { kind: "ul"; items: InlineSpan[][] }
  | { kind: "hr" };

/** `**bold**` and `*italic*` only - enough for a personal blog, and rendered as React nodes (never raw HTML). */
export function parseInline(text: string): InlineSpan[] {
  const out: InlineSpan[] = [];
  const re = /\*\*(.+?)\*\*|\*(.+?)\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push({ kind: "text", text: text.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ kind: "bold", text: m[1] });
    else out.push({ kind: "italic", text: m[2] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

/** A small Markdown subset: `## ` / `### ` headings, `> ` quotes, `- ` lists, `---` rules, blank-line paragraphs. */
export function parseMarkdown(text: string | null | undefined): MarkdownBlock[] {
  if (!text) return [];
  const blocks: MarkdownBlock[] = [];
  let para: string[] = [];
  let list: InlineSpan[][] | null = null;

  const flushPara = () => {
    if (para.length) blocks.push({ kind: "p", spans: parseInline(para.join(" ")) });
    para = [];
  };
  const flushList = () => {
    if (list) blocks.push({ kind: "ul", items: list });
    list = null;
  };

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      flushPara();
      flushList();
      continue;
    }
    if (/^-{3,}$/.test(line)) {
      flushPara();
      flushList();
      blocks.push({ kind: "hr" });
    } else if (line.startsWith("### ")) {
      flushPara();
      flushList();
      blocks.push({ kind: "h3", spans: parseInline(line.slice(4)) });
    } else if (line.startsWith("## ") || line.startsWith("# ")) {
      flushPara();
      flushList();
      blocks.push({ kind: "h2", spans: parseInline(line.replace(/^#{1,2}\s+/, "")) });
    } else if (line.startsWith(">")) {
      flushPara();
      flushList();
      const prev = blocks[blocks.length - 1];
      const spans = parseInline(line.replace(/^>\s?/, ""));
      if (prev && prev.kind === "quote") prev.spans.push({ kind: "text", text: " " }, ...spans);
      else blocks.push({ kind: "quote", spans });
    } else if (/^[-*]\s+/.test(line)) {
      flushPara();
      list = list ?? [];
      list.push(parseInline(line.replace(/^[-*]\s+/, "")));
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();
  return blocks;
}
