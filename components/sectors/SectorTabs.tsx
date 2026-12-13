"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

export type SectorTabId = "compass" | "leaders" | "ranking" | "history";

const TABS: Array<{ id: SectorTabId; label: string; emoji: string }> = [
  { id: "compass", label: "Compass", emoji: "🧭" },
  { id: "leaders", label: "Leaders", emoji: "🏆" },
  { id: "ranking", label: "Ranking", emoji: "📊" },
  { id: "history", label: "History", emoji: "🔄" },
];

const isTab = (v: string): v is SectorTabId => TABS.some((t) => t.id === v);

/** Lets any button inside the page jump to a tab: `goToSectorTab("planner")`. */
export function goToSectorTab(id: SectorTabId) {
  if (window.location.hash !== `#${id}`) history.replaceState(null, "", `#${id}`);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/**
 * Sectors as four tabs, the same pattern as Net Worth, NPS and Mutual
 * Funds (nps.css classes): the open tab lives in the URL hash so a refresh
 * keeps it; only the open panel is rendered.
 */
export function SectorTabs({ panels }: { panels: Record<SectorTabId, ReactNode> }) {
  const [active, setActive] = useState<SectorTabId>("compass");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1);
      setActive(isTab(h) ? h : "compass");
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  function choose(id: SectorTabId) {
    setActive(id);
    history.replaceState(null, "", id === "compass" ? window.location.pathname + window.location.search : `#${id}`);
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
      <div role="tablist" aria-label="Sector sections" className="nps-tabs" style={{ "--nps-tab-count": TABS.length, "--nps-tab-index": index } as CSSProperties}>
        <span className="nps-tab-pill" aria-hidden="true" />
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            role="tab"
            id={`sx-tab-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`sx-panel-${t.id}`}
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

      <div key={active} id={`sx-panel-${active}`} role="tabpanel" aria-labelledby={`sx-tab-${active}`} className="nps-panel flex flex-col gap-5">
        {panels[active]}
      </div>
    </div>
  );
}
