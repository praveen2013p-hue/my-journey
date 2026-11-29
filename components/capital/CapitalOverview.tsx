"use client";

import { EmptyState } from "@/components/EmptyState";
import type { CapitalTrackerPositionRow } from "@/lib/capital-tracker-data";
import { formatMoney, formatPct } from "@/lib/format-money";
import { quoteKey, useQuotes } from "@/lib/use-quotes";

function colorFor(value: number): string {
  return value > 0 ? "text-pos" : value < 0 ? "text-neg" : "text-muted";
}

/**
 * Single useQuotes() call shared by the summary cards and the positions
 * table, so live-priced equity and each row's live price/unrealized P&L
 * come from the same poll instead of two components each polling the
 * same symbols independently.
 */
export function CapitalOverview({
  positions,
  cashBalance,
  netContributions,
}: {
  positions: CapitalTrackerPositionRow[];
  cashBalance: number;
  netContributions: number;
}) {
  const quotes = useQuotes(positions.map((p) => ({ market: "US", symbol: p.providerSymbol })));

  const livePositions = positions.map((p) => {
    const live = p.providerSymbol ? (quotes.get(quoteKey("US", p.providerSymbol))?.price ?? null) : null;
    const currentPrice = live ?? p.currentPrice;
    const marketValue = currentPrice !== null ? currentPrice * p.qty : p.costBasis;
    const unrealizedPnlAbs = marketValue - p.costBasis;
    const unrealizedPnlPct = p.costBasis > 0 ? (unrealizedPnlAbs / p.costBasis) * 100 : null;
    return { ...p, currentPrice, marketValue, unrealizedPnlAbs, unrealizedPnlPct };
  });

  const positionsValue = livePositions.reduce((sum, p) => sum + p.marketValue, 0);
  const equity = cashBalance + positionsValue;
  const totalPnl = netContributions > 0 ? equity - netContributions : null;
  const totalPnlPct = totalPnl !== null && netContributions > 0 ? (totalPnl / netContributions) * 100 : null;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <div className="rounded-xl border border-border bg-panel p-4">
          <div className="text-xs text-muted">Cash</div>
          <div className="mt-1.5 text-2xl font-semibold tabular-nums">{formatMoney("US", cashBalance)}</div>
        </div>
        <div className="rounded-xl border border-border bg-panel p-4">
          <div className="text-xs text-muted">Positions value</div>
          <div className="mt-1.5 text-2xl font-semibold tabular-nums">{formatMoney("US", positionsValue)}</div>
        </div>
        <div className="rounded-xl border border-border bg-panel p-4">
          <div className="text-xs text-muted">Equity</div>
          <div className="mt-1.5 text-2xl font-semibold tabular-nums">{formatMoney("US", equity)}</div>
        </div>
        <div className="rounded-xl border border-border bg-panel p-4">
          <div className="text-xs text-muted">Net contributions</div>
          <div className="mt-1.5 text-2xl font-semibold tabular-nums">{formatMoney("US", netContributions)}</div>
        </div>
        <div className="rounded-xl border border-border bg-panel p-4">
          <div className="text-xs text-muted">Total P&amp;L</div>
          <div className={`mt-1.5 text-2xl font-semibold tabular-nums ${totalPnl !== null ? colorFor(totalPnl) : "text-muted"}`}>
            {totalPnl !== null ? formatMoney("US", totalPnl) : "—"}
          </div>
          {totalPnlPct !== null && <div className={`text-xs tabular-nums ${colorFor(totalPnlPct)}`}>{formatPct(totalPnlPct)}</div>}
        </div>
      </div>

      <section className="rounded-xl border border-border bg-panel p-5">
        <h2 className="mb-3.5 text-xs font-semibold uppercase tracking-wider text-muted">Positions</h2>
        {livePositions.length === 0 ? (
          <EmptyState>No open positions. Add a buy above.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-border text-xs text-muted">
                  <th className="whitespace-nowrap px-3 py-2.5 text-left font-semibold">Symbol</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Qty</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Avg cost</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Live price</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Market value</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Unrealized P&amp;L</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Unrealized %</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">% of equity</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Days held</th>
                </tr>
              </thead>
              <tbody>
                {livePositions.map((p) => {
                  const pctOfEquity = equity > 0 ? (p.marketValue / equity) * 100 : null;
                  return (
                    <tr key={p.symbol} className="border-b border-border/60">
                      <td className="whitespace-nowrap px-3 py-2.5 font-semibold">{p.symbol}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">{p.qty}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">{formatMoney("US", p.avgCost)}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        {p.currentPrice !== null ? formatMoney("US", p.currentPrice) : "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">{formatMoney("US", p.marketValue)}</td>
                      <td className={`whitespace-nowrap px-3 py-2.5 text-right ${colorFor(p.unrealizedPnlAbs)}`}>
                        {formatMoney("US", p.unrealizedPnlAbs)}
                      </td>
                      <td className={`whitespace-nowrap px-3 py-2.5 text-right ${p.unrealizedPnlPct !== null ? colorFor(p.unrealizedPnlPct) : "text-muted"}`}>
                        {formatPct(p.unrealizedPnlPct)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        {pctOfEquity !== null ? `${pctOfEquity.toFixed(1)}%` : "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">{p.daysHeld}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
