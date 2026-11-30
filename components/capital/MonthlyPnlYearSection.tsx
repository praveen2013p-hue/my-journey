import type { YearlyRealizedPnl } from "@/lib/capital-ledger";
import { formatMoney } from "@/lib/format-money";
import { MonthlyPnlRows } from "./MonthlyPnlRows";

function colorFor(value: number): string {
  return value > 0 ? "text-pos" : value < 0 ? "text-neg" : "text-muted";
}

/** One year, collapsed by default except the most recent - click to expand its month-by-month realized P&L. */
export function MonthlyPnlYearSection({ group, defaultOpen }: { group: YearlyRealizedPnl; defaultOpen: boolean }) {
  return (
    <details className="group rounded-xl border border-border bg-panel" open={defaultOpen}>
      <summary className="flex cursor-pointer select-none list-none items-center justify-between gap-3 px-5 py-4">
        <span className="text-base font-semibold">{group.year}</span>
        <span className={`text-sm font-semibold tabular-nums ${colorFor(group.yearTotal)}`}>
          {formatMoney("US", group.yearTotal)}
        </span>
      </summary>
      <div className="border-t border-border p-3">
        <MonthlyPnlRows months={group.months} />
      </div>
    </details>
  );
}
