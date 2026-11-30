import { EmptyState } from "@/components/EmptyState";
import type { YearlyRealizedPnl } from "@/lib/capital-ledger";
import { formatMoney } from "@/lib/format-money";
import { monthLabel } from "@/lib/month-utils";

function colorFor(value: number): string {
  return value > 0 ? "text-pos" : value < 0 ? "text-neg" : "text-muted";
}

/**
 * Booked profit by month, grouped by year (direct ask: "see month wise how
 * much profit I have made and in which year"). This is realized P&L from
 * closed trades only - the app doesn't keep historical daily prices, so it
 * can't also show what an open position was worth at a past month's end.
 */
export function MonthlyPnlSection({ years }: { years: YearlyRealizedPnl[] }) {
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
      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Realized P&amp;L by month</h2>
      {years.map((group, i) => (
        <details key={group.year} className="group rounded-xl border border-border bg-panel" open={i === 0}>
          <summary className="flex cursor-pointer select-none list-none items-center justify-between gap-3 px-5 py-4">
            <span className="text-base font-semibold">{group.year}</span>
            <span className={`text-sm font-semibold tabular-nums ${colorFor(group.yearTotal)}`}>
              {formatMoney("US", group.yearTotal)}
            </span>
          </summary>
          <div className="border-t border-border p-3">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-border text-xs text-muted">
                    <th className="whitespace-nowrap px-3 py-2.5 text-left font-semibold">Month</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Closed trades</th>
                    <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Realized P&amp;L</th>
                  </tr>
                </thead>
                <tbody>
                  {[...group.months].reverse().map((m) => (
                    <tr key={m.month} className="border-b border-border/60">
                      <td className="whitespace-nowrap px-3 py-2.5 font-medium">{monthLabel(m.month)}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">{m.closedTrades}</td>
                      <td className={`whitespace-nowrap px-3 py-2.5 text-right tabular-nums ${colorFor(m.pnlAbs)}`}>
                        {formatMoney("US", m.pnlAbs)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>
      ))}
    </section>
  );
}
