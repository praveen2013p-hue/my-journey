"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

export type MfTabId = "overview" | "funds" | "withdrawal" | "planner";

const TABS: Array<{ id: MfTabId; label: string; emoji: string }> = [
  { id: "overview", label: "Overview", emoji: "⛄" },
  { id: "funds", label: "Invested funds", emoji: "🧺" },
  { id: "withdrawal", label: "Withdrawal", emoji: "💧" },
  { id: "planner", label: "Planner", emoji: "🧭" },
];

const isTab = (v: string): v is MfTabId => TABS.some((t) => t.id === v);

/** Lets any button inside the page jump to a tab: `goToMfTab("planner")`. */
export function goToMfTab(id: MfTabId) {
  if (window.location.hash !== `#${id}`) history.replaceState(null, "", `#${id}`);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/**
 * Mutual Funds as four tabs, the same pattern as NPS (nps.css classes):
 * the open tab lives in the URL hash, so a refresh or switching family
 * profile keeps it; only the open panel is rendered.
 */
export function MfTabs({ panels }: { panels: Record<MfTabId, ReactNode> }) {
  const [active, setActive] = useState<MfTabId>("overview");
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

  function choose(id: MfTabId) {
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
      <div role="tablist" aria-label="Mutual fund sections" className="nps-tabs" style={{ "--nps-tab-count": TABS.length, "--nps-tab-index": index } as CSSProperties}>
        <span className="nps-tab-pill" aria-hidden="true" />
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            role="tab"
            id={`mf-tab-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`mf-panel-${t.id}`}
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

      <div key={active} id={`mf-panel-${active}`} role="tabpanel" aria-labelledby={`mf-tab-${active}`} className="nps-panel flex flex-col gap-5">
        {panels[active]}
      </div>
    </div>
  );
}
