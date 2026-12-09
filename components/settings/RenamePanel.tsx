"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DEFAULT_LABELS, LABEL_KEYS, MAX_LABEL_LENGTH, type CustomLabels } from "@/lib/custom-labels";

/**
 * "Rename anything": your own name for every page. Leave a box empty to
 * keep the built-in name. Names live on your login only - nobody else who
 * signs in sees them, and page links don't change.
 */
export function RenamePanel({ initial }: { initial: CustomLabels }) {
  const router = useRouter();
  const [draft, setDraft] = useState<CustomLabels>(initial);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);

  async function save(next: CustomLabels) {
    setState("saving");
    try {
      const res = await fetch("/api/settings/labels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ labels: next }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as { labels: CustomLabels };
      setDraft(body.labels);
      setState("saved");
      router.refresh();
    } catch {
      setState("error");
    }
  }

  const renamed = Object.keys(initial).length;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        Give any page your own name. It shows in the sidebar and on the page itself. Only you see your names, and
        page links stay the same. Leave a box empty to keep the original. Section headings in the sidebar can be
        renamed with the pencil next to them.
      </p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {LABEL_KEYS.map((key) => (
          <label key={key} className="flex flex-col gap-1 text-[11px] font-medium uppercase tracking-wider text-muted">
            {DEFAULT_LABELS[key]}
            <input
              type="text"
              value={draft[key] ?? ""}
              placeholder={DEFAULT_LABELS[key]}
              maxLength={MAX_LABEL_LENGTH}
              onChange={(e) => {
                setState("idle");
                setDraft((d) => {
                  const next = { ...d };
                  if (e.target.value) next[key] = e.target.value;
                  else delete next[key];
                  return next;
                });
              }}
              className={`min-h-[40px] rounded-lg border bg-field px-3 py-2 text-sm normal-case tracking-normal text-text ${draft[key] ? "border-gold-border" : "border-border-strong"}`}
            />
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={!dirty || state === "saving"}
          onClick={() => save(draft)}
          className="min-h-[44px] rounded-lg border border-gold bg-gold px-3.5 py-2 font-semibold text-bg hover:bg-gold-hover disabled:opacity-50"
        >
          {state === "saving" ? "Saving…" : "Save names"}
        </button>
        {renamed > 0 && (
          <button
            type="button"
            onClick={() => save({})}
            className="min-h-[44px] rounded-lg border border-border-strong bg-panel-alt px-3.5 py-2 text-sm text-muted hover:text-text"
          >
            Reset all to original
          </button>
        )}
        <span className="text-xs text-muted" aria-live="polite">
          {state === "saved" ? "Saved. Your names are live." : state === "error" ? "Couldn't save, please try again." : `${renamed} renamed`}
        </span>
      </div>
    </div>
  );
}
