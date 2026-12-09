"use client";

import { useState } from "react";
import { hostOf, isSafeUrl, normaliseUrl, type SavedLink } from "@/lib/personal-space/links";

/** Favicon-free link chip list with an inline "add link" row. Controlled: the parent decides when to save. */
export function SavedLinksEditor({
  links,
  onChange,
  busy = false,
  compact = false,
}: {
  links: SavedLink[];
  onChange: (next: SavedLink[]) => void;
  busy?: boolean;
  compact?: boolean;
}) {
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  function add() {
    const u = normaliseUrl(url);
    if (!isSafeUrl(u)) {
      setError("Paste a web address, like booking.com/…");
      return;
    }
    setError(null);
    onChange([...links, { title: title.trim() || hostOf(u), url: u }]);
    setTitle("");
    setUrl("");
  }

  return (
    <div className="flex flex-col gap-2">
      {links.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {links.map((l, i) => (
            <li key={`${l.url}-${i}`} className="group flex items-center gap-3 rounded-xl border border-border bg-panel px-3 py-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gold-wash text-sm font-bold uppercase text-gold-light">
                {hostOf(l.url).charAt(0)}
              </span>
              <a href={l.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-text group-hover:text-gold-light">{l.title}</span>
                <span className="block truncate text-xs text-muted">{hostOf(l.url)}</span>
              </a>
              <button
                type="button"
                disabled={busy}
                onClick={() => onChange(links.filter((_, j) => j !== i))}
                aria-label={`Remove ${l.title}`}
                className="rounded-md px-2 py-1 text-xs text-muted hover:text-neg"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className={`flex flex-wrap gap-2 ${compact ? "" : "rounded-xl border border-dashed border-border-strong p-2"}`}>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Name (e.g. Hotel I liked)"
          className="min-h-[38px] w-44 flex-1 rounded-lg border border-border-strong bg-field px-3 text-sm text-text"
        />
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder="Paste link"
          className="min-h-[38px] w-56 flex-[2] rounded-lg border border-border-strong bg-field px-3 text-sm text-text"
        />
        <button
          type="button"
          onClick={add}
          disabled={busy || !url.trim()}
          className="min-h-[38px] rounded-lg border border-gold-border px-3 text-sm font-medium text-gold-light hover:bg-gold-wash disabled:opacity-50"
        >
          + Save link
        </button>
      </div>
      {error && <span className="text-xs text-neg">{error}</span>}
    </div>
  );
}
