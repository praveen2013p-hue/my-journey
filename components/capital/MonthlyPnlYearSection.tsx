import type { YearlyRealizedPnl } from "@/lib/capital-ledger";
import type { Market } from "@/lib/db/schema-types";
import { colorForSigned, formatMoney, formatPct } from "@/lib/format-money";
import { MonthlyPnlRows } from "./MonthlyPnlRows";

/** One year, collapsed by default except the most recent - click to expand its month-by-month realized P&L. */
export function MonthlyPnlYearSection({
  market,
  group,
  defaultOpen,
}: {
  market: Market;
  group: YearlyRealizedPnl;
  defaultOpen: boolean;
}) {
  return (
    <details className="group rounded-xl border border-border bg-panel" open={defaultOpen}>
      <summary className="flex cursor-pointer select-none list-none items-center justify-between gap-3 px-5 py-4">
        <span className="text-base font-semibold">{group.year}</span>
        <span className={`flex items-baseline gap-1.5 text-sm font-semibold tabular-nums ${colorForSigned(group.yearTotal)}`}>
          {formatMoney(market, group.yearTotal)}
          <span className="text-xs font-medium text-muted">({formatPct(group.yearReturnPct)})</span>
        </span>
      </summary>
      <div className="border-t border-border p-3">
        <MonthlyPnlRows market={market} months={group.months} />
      </div>
    </details>
  );
}
