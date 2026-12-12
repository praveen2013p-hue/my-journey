import type { MonthlyRealizedPnl } from "@/lib/capital-ledger";
import type { Market } from "@/lib/db/schema-types";
import { colorForSigned, formatMoney, formatPct } from "@/lib/format-money";
import { monthLabel } from "@/lib/month-utils";

export function MonthlyPnlRows({ market, months }: { market: Market; months: MonthlyRealizedPnl[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-border text-xs text-muted">
            <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-left font-semibold">Month</th>
            <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Closed trades</th>
            <th scope="col"
              className="whitespace-nowrap px-3 py-2.5 text-right font-semibold"
              title="Capital tied up in that month's closed trades (buy price x qty)"
            >
              Deployed capital
            </th>
            <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Realized P&amp;L</th>
            <th scope="col"
              className="whitespace-nowrap px-3 py-2.5 text-right font-semibold"
              title="Realized P&L / deployed capital for that month"
            >
              Return %
            </th>
          </tr>
        </thead>
        <tbody>
          {[...months].reverse().map((m) => (
            <tr key={m.month} className="border-b border-border/60">
              <td className="whitespace-nowrap px-3 py-2.5 font-medium">{monthLabel(m.month)}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right">{m.closedTrades}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-muted">
                {formatMoney(market, m.deployedCapital)}
              </td>
              <td className={`whitespace-nowrap px-3 py-2.5 text-right tabular-nums ${colorForSigned(m.pnlAbs)}`}>
                {formatMoney(market, m.pnlAbs)}
              </td>
              <td className={`whitespace-nowrap px-3 py-2.5 text-right tabular-nums ${colorForSigned(m.returnPct)}`}>
                {formatPct(m.returnPct)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
