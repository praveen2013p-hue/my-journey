"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

export type NwTabId = "overview" | "breakdown" | "growth";

const TABS: Array<{ id: NwTabId; label: string; emoji: string }> = [
  { id: "overview", label: "Overview", emoji: "🏙️" },
  { id: "breakdown", label: "Where it sits", emoji: "🧩" },
  { id: "growth", label: "Growth & goal", emoji: "📈" },
];

const isTab = (v: string): v is NwTabId => TABS.some((t) => t.id === v);

/** Lets any button inside the page jump to a tab: `goToNwTab("planner")`. */
export function goToNwTab(id: NwTabId) {
  if (window.location.hash !== `#${id}`) history.replaceState(null, "", `#${id}`);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/**
 * Net Worth as three tabs, the same pattern as NPS and Mutual Funds
 * (nps.css classes): the open tab lives in the URL hash so a refresh keeps
 * it; only the open panel is rendered.
 */
export function NwTabs({ panels }: { panels: Record<NwTabId, ReactNode> }) {
  const [active, setActive] = useState<NwTabId>("overview");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1);
      setActive(isTab(h) ? h : "overview");
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  function choose(id: NwTabId) {
    setActive(id);
    history.replaceState(null, "", id === "overview" ? window.location.pathname + window.location.search : `#${id}`);
  }

  function onKey(e: React.KeyboardEvent, i: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = (i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length;
    choose(TABS[next].id);
    tabRefs.current[next]?.focus();
  }

  const index = TABS.findIndex((t) => t.id === active);

  return (
    <div className="flex flex-col gap-5">
      <div role="tablist" aria-label="Net worth sections" className="nps-tabs" style={{ "--nps-tab-count": TABS.length, "--nps-tab-index": index } as CSSProperties}>
        <span className="nps-tab-pill" aria-hidden="true" />
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            role="tab"
            id={`nw-tab-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`nw-panel-${t.id}`}
            tabIndex={active === t.id ? 0 : -1}
            onClick={() => choose(t.id)}
            onKeyDown={(e) => onKey(e, i)}
            className="nps-tab"
          >
            <span className="nps-tab-emoji" aria-hidden="true">
              {t.emoji}
            </span>
            <span className="truncate max-sm:text-[11.5px]">{t.label}</span>
          </button>
        ))}
      </div>

      <div key={active} id={`nw-panel-${active}`} role="tabpanel" aria-labelledby={`nw-tab-${active}`} className="nps-panel flex flex-col gap-5">
        {panels[active]}
      </div>
    </div>
  );
}
