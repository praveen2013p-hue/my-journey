"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { NpsPlanProvider } from "./plan-settings";

export type NpsTabId = "overview" | "growth" | "withdrawals" | "planner";

const TABS: Array<{ id: NpsTabId; label: string; emoji: string }> = [
  { id: "overview", label: "Overview", emoji: "🌱" },
  { id: "growth", label: "Growth", emoji: "🌳" },
  { id: "withdrawals", label: "Withdrawals", emoji: "💸" },
  { id: "planner", label: "Planner", emoji: "🧭" },
];

const isTab = (v: string): v is NpsTabId => TABS.some((t) => t.id === v);

/** Lets any button inside the page jump to a tab: `goToNpsTab("planner")`. */
export function goToNpsTab(id: NpsTabId) {
  if (window.location.hash !== `#${id}`) {
    history.replaceState(null, "", `#${id}`);
  }
  window.dispatchEvent(new HashChangeEvent("hashchange"));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/**
 * The NPS page as four tabs. The open tab lives in the URL hash (#planner),
 * so a refresh or a shared link opens the same tab; only the open panel is
 * rendered.
 */
export function NpsTabs({ panels }: { panels: Record<NpsTabId, ReactNode> }) {
  const [active, setActive] = useState<NpsTabId>("overview");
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

  function choose(id: NpsTabId) {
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
    <NpsPlanProvider>
      <div className="flex flex-col gap-5">
        <div
          role="tablist"
          aria-label="NPS sections"
          className="nps-tabs"
          style={{ "--nps-tab-count": TABS.length, "--nps-tab-index": index } as CSSProperties}
        >
          <span className="nps-tab-pill" aria-hidden="true" />
          {TABS.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              role="tab"
              id={`nps-tab-${t.id}`}
              aria-selected={active === t.id}
              aria-controls={`nps-panel-${t.id}`}
              tabIndex={active === t.id ? 0 : -1}
              onClick={() => choose(t.id)}
              onKeyDown={(e) => onKey(e, i)}
              className="nps-tab"
            >
              <span className="nps-tab-emoji" aria-hidden="true">
                {t.emoji}
              </span>
              <span className="truncate max-sm:text-[12px]">{t.label}</span>
            </button>
          ))}
        </div>

        <div key={active} id={`nps-panel-${active}`} role="tabpanel" aria-labelledby={`nps-tab-${active}`} className="nps-panel flex flex-col gap-5">
          {panels[active]}
        </div>
      </div>
    </NpsPlanProvider>
  );
}
