import type { MonthlyRealizedPnl } from "@/lib/capital-ledger";
import { formatMoney } from "@/lib/format-money";
import { monthLabel } from "@/lib/month-utils";

function colorFor(value: number): string {
  return value > 0 ? "text-pos" : value < 0 ? "text-neg" : "text-muted";
}

export function MonthlyPnlRows({ months }: { months: MonthlyRealizedPnl[] }) {
  return (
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
          {[...months].reverse().map((m) => (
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
  );
}
