"use client";

import { useEffect, useState } from "react";
import {
  findCovers,
  normaliseCoverUrl,
  type CoverCandidate,
} from "@/lib/personal-space/covers";

/**
 * Looks up real covers for a title/author and lets the user pick one,
 * choose "No cover" (a generated cloth cover is drawn instead) or paste an
 * image link. `value` is the chosen URL or null. When `autoPick` is on, the
 * best match is chosen as soon as results arrive (until the user picks).
 */
export function CoverPicker({
  title,
  author,
  value,
  onChange,
  autoPick = true,
}: {
  title: string;
  author: string;
  value: string | null;
  onChange: (url: string | null) => void;
  autoPick?: boolean;
}) {
  const [candidates, setCandidates] = useState<CoverCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const [broken, setBroken] = useState<Set<string>>(new Set());

  useEffect(() => {
    const t = title.trim();
    if (t.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const found = await findCovers(t, author, {
          signal: controller.signal,
        });
        setCandidates(found);
        setBroken(new Set());
        if (autoPick && !touched) onChange(found[0]?.url ?? null);
      } catch {
        // aborted - a newer search is on its way
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 650);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
    // onChange/touched intentionally left out: only a new title/author starts a new search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, author, autoPick]);

  function pick(url: string | null) {
    setTouched(true);
    onChange(url);
  }

  const visible =
    title.trim().length < 2 ? [] : candidates.filter((c) => !broken.has(c.url));
  const customChosen = value && !candidates.some((c) => c.url === value);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted">
          Cover{" "}
          {loading ? (
            <span className="text-gold-light">· searching…</span>
          ) : title.trim().length < 2 ? (
            <span>· type a title to find it</span>
          ) : visible.length ? (
            <span>· tap to choose</span>
          ) : (
            <span>· none found, a cloth cover will be made</span>
          )}
        </span>
        <button
          type="button"
          onClick={() => setPasting((p) => !p)}
          className="text-xs text-gold-light hover:underline"
        >
          {pasting ? "Hide link" : "Paste image link"}
        </button>
      </div>
      <div className="ps-cover-pick-row">
        <button
          type="button"
          onClick={() => pick(null)}
          data-active={value === null}
          className="ps-cover-pick ps-cover-pick-none"
          aria-label="No cover image"
        >
          <span className="text-[11px] leading-tight">No cover</span>
        </button>
        {customChosen && (
          <button
            type="button"
            data-active
            className="ps-cover-pick"
            aria-label="Your pasted cover"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={value} alt="" referrerPolicy="no-referrer" />
          </button>
        )}
        {visible.map((c) => (
          <button
            key={c.url}
            type="button"
            onClick={() => pick(c.url)}
            data-active={value === c.url}
            className="ps-cover-pick"
            aria-label="Use this cover"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={c.url}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              onLoad={(e) => {
                // Open Library answers a missing cover with a 1x1 image.
                if (e.currentTarget.naturalWidth < 10)
                  setBroken((s) => new Set(s).add(c.url));
              }}
              onError={() => setBroken((s) => new Set(s).add(c.url))}
            />
          </button>
        ))}
        {loading && !visible.length && (
          <span
            className="ps-cover-pick ps-cover-pick-loading"
            aria-hidden="true"
          />
        )}
      </div>
      {pasting && (
        <div className="flex gap-2">
          <input
            type="url"
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            placeholder="https://… image of the cover"
            className="min-h-[38px] flex-1 rounded-lg border border-border-strong bg-field px-3 text-sm text-text"
          />
          <button
            type="button"
            onClick={() => {
              const url = normaliseCoverUrl(pasted);
              if (url) {
                pick(url);
                setPasting(false);
                setPasted("");
              }
            }}
            disabled={!normaliseCoverUrl(pasted)}
            className="rounded-lg border border-gold-border px-3 text-sm text-gold-light disabled:opacity-50"
          >
            Use
          </button>
        </div>
      )}
    </div>
  );
}
