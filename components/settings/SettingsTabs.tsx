"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

export type SettingsTabId = "overview" | "general" | "security" | "trading" | "maintenance";

const TABS: Array<{ id: SettingsTabId; label: string; short: string; emoji: string }> = [
  { id: "overview", label: "Overview", short: "Overview", emoji: "✨" },
  { id: "general", label: "You & look", short: "You", emoji: "🎨" },
  { id: "security", label: "Security", short: "Security", emoji: "🛡️" },
  { id: "trading", label: "Trading data", short: "Trading", emoji: "📡" },
  { id: "maintenance", label: "Backups & data", short: "Backups", emoji: "💾" },
];

/** Old section anchors (#market-data from before the redesign) still land somewhere sensible. */
const ALIASES: Record<string, SettingsTabId> = { "market-data": "trading" };

function toTab(v: string): SettingsTabId | null {
  if (ALIASES[v]) return ALIASES[v];
  return TABS.some((t) => t.id === v) ? (v as SettingsTabId) : null;
}

/** Lets any button inside the page jump to a tab: `goToSettingsTab("security")`. */
export function goToSettingsTab(id: SettingsTabId) {
  if (window.location.hash !== `#${id}`) history.replaceState(null, "", `${window.location.pathname}#${id}`);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/**
 * Settings as five tabs, the same pattern as NPS / Mutual Funds / Net Worth
 * (nps.css classes). The open tab lives in the URL hash so a refresh keeps
 * it and old links like /settings#security still work. `fallback` is the
 * tab to open when there is no hash - the page picks it from a result in
 * the query string (e.g. ?backup=ok opens Backups) so the message is seen.
 */
export function SettingsTabs({ panels, fallback = "overview" }: { panels: Record<SettingsTabId, ReactNode>; fallback?: SettingsTabId }) {
  const [active, setActive] = useState<SettingsTabId>(fallback);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const read = () => setActive(toTab(window.location.hash.slice(1)) ?? fallback);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [fallback]);

  function choose(id: SettingsTabId) {
    setActive(id);
    history.replaceState(null, "", id === "overview" ? window.location.pathname : `${window.location.pathname}#${id}`);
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
      <div
        role="tablist"
        aria-label="Settings sections"
        className="nps-tabs set-tabs"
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
            id={`set-tab-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`set-panel-${t.id}`}
            tabIndex={active === t.id ? 0 : -1}
            onClick={() => choose(t.id)}
            onKeyDown={(e) => onKey(e, i)}
            className="nps-tab"
          >
            <span className="nps-tab-emoji" aria-hidden="true">
              {t.emoji}
            </span>
            <span className="truncate max-sm:hidden">{t.label}</span>
            <span className="truncate sm:hidden">{t.short}</span>
          </button>
        ))}
      </div>

      <div key={active} id={`set-panel-${active}`} role="tabpanel" aria-labelledby={`set-tab-${active}`} className="nps-panel flex flex-col gap-5">
        {panels[active]}
      </div>
    </div>
  );
}

/** A card or link that opens another Settings tab. */
export function SettingsTabLink({
  tab,
  className,
  children,
  label,
  style,
}: {
  tab: SettingsTabId;
  className?: string;
  children: ReactNode;
  label?: string;
  style?: CSSProperties;
}) {
  return (
    <button type="button" onClick={() => goToSettingsTab(tab)} className={className} aria-label={label} style={style}>
      {children}
    </button>
  );
}
