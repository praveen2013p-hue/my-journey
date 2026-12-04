"use client";

import type { PersonalSpaceTab } from "./PersonalSpaceTabs";

export interface CategorySummary {
  tab: PersonalSpaceTab;
  label: string;
  count: number;
  latest: string[];
}

export function HomeSummary({
  summaries,
  onNavigate,
}: {
  summaries: CategorySummary[];
  onNavigate: (tab: PersonalSpaceTab) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {summaries.map((s) => (
        <button
          key={s.tab}
          type="button"
          onClick={() => onNavigate(s.tab)}
          className="mj-fade-in flex flex-col gap-2 rounded-xl border border-border bg-panel p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-lg hover:shadow-black/10"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-serif text-base font-semibold">{s.label}</h3>
            <span className="text-xs text-muted">
              {s.count} {s.count === 1 ? "entry" : "entries"}
            </span>
          </div>
          {s.latest.length === 0 ? (
            <p className="text-xs text-muted">Nothing here yet.</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {s.latest.map((text, i) => (
                <li key={i} className="truncate text-sm text-muted">
                  {text}
                </li>
              ))}
            </ul>
          )}
        </button>
      ))}
    </div>
  );
}
