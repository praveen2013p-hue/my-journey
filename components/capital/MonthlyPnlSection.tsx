"use client";

import { useEffect, useState } from "react";
import { EmptyState } from "@/components/EmptyState";
import type { YearlyRealizedPnl } from "@/lib/capital-ledger";
import type { Market } from "@/lib/db/schema-types";
import { MonthlyPnlYearGrid } from "./MonthlyPnlYearGrid";
import { MonthlyPnlYearSection } from "./MonthlyPnlYearSection";

type ViewMode = "list" | "grid";

const VIEW_STORAGE_KEY = "mj.capitalTracker.monthlyPnlView";

/**
 * Booked profit by month, grouped by year (direct ask: "see month wise how
 * much profit I have made and in which year"). This is realized P&L from
 * closed trades only - the app doesn't keep historical daily prices, so it
 * can't also show what an open position was worth at a past month's end.
 *
 * List (stacked, collapsible-per-year) vs Grid (square year tiles, click to
 * see that year's months) - a look preference, not new data, same toggle as
 * Mutual Funds/NPS (components/mutual-funds/YearGroupsView.tsx).
 */
export function MonthlyPnlSection({ market, years }: { market: Market; years: YearlyRealizedPnl[] }) {
  const [view, setView] = useState<ViewMode>("list");

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(VIEW_STORAGE_KEY);
      if (stored === "list" || stored === "grid") {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setView(stored);
      }
    } catch {
      // localStorage unavailable (private window etc.) - default to list.
    }
  }, []);

  function choose(next: ViewMode) {
    setView(next);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }

  if (years.length === 0) {
    return (
      <section className="rounded-xl border border-border bg-panel p-5">
        <h2 className="mb-3.5 text-xs font-semibold uppercase tracking-wider text-muted">Realized P&amp;L by month</h2>
        <EmptyState>No closed trades yet - this fills in once you close a position.</EmptyState>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Realized P&amp;L by month</h2>
        <div className="flex gap-2">
          {(["list", "grid"] as ViewMode[]).map((mode) => (
            <span
              key={mode}
              role="button"
              tabIndex={0}
              onClick={() => choose(mode)}
              onKeyDown={(e) => e.key === "Enter" && choose(mode)}
              className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-medium capitalize ${
                view === mode
                  ? "border-gold-border bg-gold-wash-strong text-gold-light"
                  : "border-border-strong text-muted"
              }`}
            >
              {mode}
            </span>
          ))}
        </div>
      </div>

      {view === "grid" ? (
        <MonthlyPnlYearGrid market={market} groups={years} />
      ) : (
        <div className="flex flex-col gap-3">
          {years.map((group, i) => (
            <MonthlyPnlYearSection key={group.year} market={market} group={group} defaultOpen={i === 0} />
          ))}
        </div>
      )}
    </section>
  );
}
