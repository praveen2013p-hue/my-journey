"use client";

import { useState } from "react";
import type { YearlyRealizedPnl } from "@/lib/capital-ledger";
import type { Market } from "@/lib/db/schema-types";
import { colorForSigned, formatMoney, formatPct } from "@/lib/format-money";
import { MonthlyPnlRows } from "./MonthlyPnlRows";

/** Square year tiles in a grid - an alternative to the stacked list, click a tile to see that year's months below. */
export function MonthlyPnlYearGrid({ market, groups }: { market: Market; groups: YearlyRealizedPnl[] }) {
  const [selectedYear, setSelectedYear] = useState<string | null>(null);
  const selected = groups.find((g) => g.year === selectedYear) ?? null;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8">
        {groups.map((group) => {
          const isSelected = group.year === selectedYear;
          return (
            <button
              key={group.year}
              type="button"
              onClick={() => setSelectedYear(isSelected ? null : group.year)}
              className={`flex aspect-square flex-col items-center justify-center gap-0.5 rounded-lg border p-2 text-center transition-colors ${
                isSelected
                  ? "border-gold-border bg-gold-wash-strong"
                  : "border-border bg-panel hover:border-border-strong hover:bg-panel-alt"
              }`}
            >
              <span className={`text-base font-semibold ${isSelected ? "text-gold-light" : ""}`}>{group.year}</span>
              <span className="text-[11px] text-muted">
                {group.months.length} month{group.months.length === 1 ? "" : "s"}
              </span>
              <span className={`text-[11px] font-medium ${colorForSigned(group.yearTotal)}`}>
                {formatMoney(market, group.yearTotal)} ({formatPct(group.yearReturnPct)})
              </span>
            </button>
          );
        })}
      </div>

      {selected && (
        <div className="rounded-xl border border-border bg-panel p-3">
          <h3 className="mb-2 px-2 text-sm font-semibold">{selected.year}</h3>
          <MonthlyPnlRows market={market} months={selected.months} />
          <div className="mt-2 px-2 text-sm">
            <span className="text-muted">{selected.year} realized P&amp;L: </span>
            <span className={`font-semibold ${colorForSigned(selected.yearTotal)}`}>
              {formatMoney(market, selected.yearTotal)} ({formatPct(selected.yearReturnPct)})
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
