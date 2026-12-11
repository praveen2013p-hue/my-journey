"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { OPEN_SEARCH_EVENT } from "../mobile/MobileDock";
import { SearchIcon } from "@/components/icons";
import type { SearchResult, SearchResultType } from "@/lib/search-data";

const TYPE_LABELS: Record<SearchResultType, string> = {
  trade: "Trading",
  book: "Books",
  life_entry: "Personal Space",
  note: "Notes",
};

const TYPE_ORDER: SearchResultType[] = ["life_entry", "book", "note", "trade"];
const DEBOUNCE_MS = 250;

function groupResults(results: SearchResult[]): Array<{ type: SearchResultType; items: SearchResult[] }> {
  return TYPE_ORDER.map((type) => ({ type, items: results.filter((r) => r.type === type) })).filter(
    (g) => g.items.length > 0,
  );
}

/**
 * `global`: this copy answers Cmd+K and the phone dock's search button.
 * The sidebar renders the palette twice (desktop rail + phone drawer), so
 * only one copy may listen, or both would open at once.
 */
export function CommandPalette({ collapsed, global = true }: { collapsed: boolean; global?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  function close() {
    setOpen(false);
    setQuery("");
    setResults([]);
    setActiveIndex(0);
  }

  // Cmd+K / Ctrl+K opens the palette from anywhere in the app - the
  // standard "command palette" convention (Linear, Notion, VS Code, ...).
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (global && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    }
    const openFromDock = () => setOpen(true);
    window.addEventListener("keydown", handleKeyDown);
    if (global) window.addEventListener(OPEN_SEARCH_EVENT, openFromDock);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener(OPEN_SEARCH_EVENT, openFromDock);
    };
  }, [global]);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) return; // render derives the "too short" state directly from `query` below
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal });
        if (res.ok) {
          const data = await res.json();
          setResults(data.results ?? []);
          setActiveIndex(0);
        }
      } catch {
        // aborted or network hiccup - leave previous results in place
      } finally {
        setLoading(false);
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const trimmedQuery = query.trim();
  const effectiveResults = trimmedQuery.length < 2 ? [] : results;
  const groups = groupResults(effectiveResults);
  const flat = groups.flatMap((g) => g.items);

  function select(result: SearchResult) {
    close();
    router.push(result.href);
  }

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, flat.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      const active = flat[activeIndex];
      if (active) select(active);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`flex min-h-[40px] items-center gap-2.5 rounded-xl border border-border-strong bg-panel-alt px-3 text-sm text-muted transition-colors hover:bg-panel hover:text-text ${
          collapsed ? "justify-center px-2.5" : ""
        }`}
        aria-label="Search everything"
      >
        <SearchIcon />
        {!collapsed && (
          <>
            <span className="flex-1 text-left">Search…</span>
            <span className="rounded border border-border-strong px-1.5 py-0.5 text-[10px] text-muted">⌘K</span>
          </>
        )}
      </button>

      {/* Portalled to <body>: the palette must show even when opened from a
          copy whose sidebar is hidden (phone) or mid-animation (drawer). */}
      {open && createPortal(
        <div
          className="mj-backdrop fixed inset-0 z-[60] flex items-start justify-center bg-black/60 p-4 pt-[12vh] backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Search"
          onClick={close}
        >
          <div
            className="mj-scale-in w-full max-w-lg overflow-hidden rounded-xl border border-border bg-panel shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
              <SearchIcon className="text-muted" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Search trades, books, travel, dreams…"
                aria-label="Search everything"
                className="mj-palette-input min-h-[28px] flex-1 bg-transparent text-base text-text placeholder:text-muted focus:outline-none md:text-sm"
              />
              {trimmedQuery.length >= 2 && loading && <span className="text-xs text-muted">Searching…</span>}
            </div>

            <div className="max-h-[50vh] overflow-y-auto p-2">
              {trimmedQuery.length < 2 ? (
                <p className="px-2 py-6 text-center text-sm text-muted">Type at least 2 characters to search.</p>
              ) : !loading && flat.length === 0 ? (
                <p className="px-2 py-6 text-center text-sm text-muted">No results for &quot;{trimmedQuery}&quot;.</p>
              ) : (
                groups.map((group) => (
                  <div key={group.type} className="mb-1.5 last:mb-0">
                    <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                      {TYPE_LABELS[group.type]}
                    </p>
                    {group.items.map((item) => {
                      const index = flat.indexOf(item);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => select(item)}
                          className={`flex w-full flex-col items-start gap-0.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                            index === activeIndex ? "bg-gold-wash-strong text-gold-light" : "text-text hover:bg-panel-alt"
                          }`}
                        >
                          <span className="min-w-0 truncate text-sm">{item.title}</span>
                          <span className="text-xs text-muted">{item.subtitle}</span>
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
