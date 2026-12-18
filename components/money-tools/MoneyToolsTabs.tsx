"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

export type ToolTab = "goals" | "reminders" | "tax" | "size" | "reports";

const TABS: Array<{ id: ToolTab; label: string; emoji: string }> = [
  { id: "goals", label: "Goals", emoji: "🎯" },
  { id: "reminders", label: "Reminders", emoji: "🔔" },
  { id: "tax", label: "Tax", emoji: "🧾" },
  { id: "size", label: "Position size", emoji: "📐" },
  { id: "reports", label: "Reports", emoji: "📄" },
];
const isTab = (v: string): v is ToolTab => TABS.some((t) => t.id === v);

/** Five tabs, same look as Mutual Funds / NPS; the open tab lives in the URL hash. */
export function MoneyToolsTabs({ panels }: { panels: Record<ToolTab, ReactNode> }) {
  const [active, setActive] = useState<ToolTab>("goals");
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1);
      setActive(isTab(h) ? h : "goals");
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  function choose(id: ToolTab) {
    setActive(id);
    history.replaceState(null, "", id === "goals" ? window.location.pathname + window.location.search : `#${id}`);
  }
  function onKey(e: React.KeyboardEvent, i: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = (i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length;
    choose(TABS[next].id);
    refs.current[next]?.focus();
  }
  const index = TABS.findIndex((t) => t.id === active);

  return (
    <div className="flex flex-col gap-5">
      <div role="tablist" aria-label="Money tools" className="nps-tabs" style={{ "--nps-tab-count": TABS.length, "--nps-tab-index": index } as CSSProperties}>
        <span className="nps-tab-pill" aria-hidden="true" />
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            id={`mt-tab-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`mt-panel-${t.id}`}
            tabIndex={active === t.id ? 0 : -1}
            onClick={() => choose(t.id)}
            onKeyDown={(e) => onKey(e, i)}
            className="nps-tab"
          >
            <span className="nps-tab-emoji" aria-hidden="true">{t.emoji}</span>
            <span className="truncate max-sm:text-[11px]">{t.label}</span>
          </button>
        ))}
      </div>
      <div key={active} id={`mt-panel-${active}`} role="tabpanel" aria-labelledby={`mt-tab-${active}`} className="nps-panel flex flex-col gap-5">
        {panels[active]}
      </div>
    </div>
  );
}
