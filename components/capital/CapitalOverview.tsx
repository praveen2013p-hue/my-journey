"use client";

import { useMemo, useState } from "react";
import { Chip } from "@/components/Chip";
import { EmptyState } from "@/components/EmptyState";
import { computeXirrForCapitalTracker } from "@/lib/capital-ledger";
import type { CapitalTrackerPositionRow } from "@/lib/capital-tracker-data";
import type { CashFlowRow, Market } from "@/lib/db/schema-types";
import { formatMoney, formatPct } from "@/lib/format-money";
import { quoteKey, useQuotes } from "@/lib/use-quotes";
import { InlineSellForm } from "./InlineSellForm";
import { StockName } from "@/components/chart/StockChart";

function colorFor(value: number): string {
  return value > 0 ? "text-pos" : value < 0 ? "text-neg" : "text-muted";
}

/**
 * Single useQuotes() call shared by the hero equity/XIRR figures and the
 * positions table, so live-priced equity and each row's live price/
 * unrealized P&L come from the same poll instead of two components each
 * polling the same symbols independently.
 */
export function CapitalOverview({
  market,
  positions,
  cashFlows,
  cashBalance,
  netContributions,
}: {
  market: Market;
  positions: CapitalTrackerPositionRow[];
  cashFlows: CashFlowRow[];
  cashBalance: number;
  netContributions: number;
}) {
  const [closingSymbol, setClosingSymbol] = useState<string | null>(null);
  const quotes = useQuotes([
    ...positions.map((p) => ({ market, symbol: p.providerSymbol })),
    // Yahoo's forex ticker for the live USD/INR rate - same quote poll as
    // every US position, so it costs nothing extra and stays in sync with
    // them. Not needed for the IN tracker, which is already denominated in
    // rupees with no conversion step.
    ...(market === "US" ? [{ market: "US" as const, symbol: "USDINR=X" }] : []),
  ]);
  const usdInrRate = market === "US" ? quotes.get(quoteKey("US", "USDINR=X"))?.price ?? null : null;

  const livePositions = useMemo(
    () =>
      positions.map((p) => {
        const live = p.providerSymbol ? (quotes.get(quoteKey(market, p.providerSymbol))?.price ?? null) : null;
        const currentPrice = live ?? p.currentPrice;
        const marketValue = currentPrice !== null ? currentPrice * p.qty : p.costBasis;
        const unrealizedPnlAbs = marketValue - p.costBasis;
        const unrealizedPnlPct = p.costBasis > 0 ? (unrealizedPnlAbs / p.costBasis) * 100 : null;
        return { ...p, currentPrice, marketValue, unrealizedPnlAbs, unrealizedPnlPct };
      }),
    [positions, quotes, market],
  );

  const { equity, totalPnl, totalPnlPct, xirrPct } = useMemo(() => {
    const positionsValue = livePositions.reduce((sum, p) => sum + p.marketValue, 0);
    const equity = cashBalance + positionsValue;
    const totalPnl = equity - netContributions;
    const totalPnlPct = netContributions > 0 ? (totalPnl / netContributions) * 100 : null;
    const todayIso = new Date().toISOString().slice(0, 10);
    const xirrPct = computeXirrForCapitalTracker(cashFlows, equity, todayIso);
    return { equity, totalPnl, totalPnlPct, xirrPct };
  }, [livePositions, cashBalance, netContributions, cashFlows]);

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-xl border border-border bg-panel p-5 shadow-md" aria-label="Capital overview">
        <div className="mb-3.5 flex items-center justify-between gap-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Overview</h2>
          {market === "US" && (
            <span data-privacy-skip className="text-xs text-muted" title="Live USD/INR rate (Yahoo, ~15 min delayed)">
              {usdInrRate !== null ? `1 USD = ₹${usdInrRate.toFixed(2)}` : "USD/INR —"}
            </span>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {/* Hero: the one number everything else supports - present value already includes booked profit, since it's cash + positions at today's price */}
          <div className="min-w-0">
            <div className="text-xs text-muted">Present value</div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="truncate text-[34px] font-semibold leading-none tabular-nums" title={formatMoney(market, equity)}>
                {formatMoney(market, equity)}
              </span>
              <Chip variant={xirrPct !== null ? (xirrPct >= 0 ? "green" : "red") : "neutral"}>
                {xirrPct !== null ? `${formatPct(xirrPct)} XIRR` : "XIRR —"}
              </Chip>
            </div>
          </div>

          {/* Secondary: what built the hero number */}
          <div className="grid grid-cols-2 gap-4 border-t border-border pt-3.5">
            <div className="min-w-0">
              <div className="text-xs text-muted">Total cash deposited</div>
              <div className="mt-0.5 truncate text-lg font-semibold tabular-nums" title={formatMoney(market, netContributions)}>
                {formatMoney(market, netContributions)}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-xs text-muted">Overall gain</div>
              <div
                className={`mt-0.5 flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-lg font-semibold tabular-nums ${colorFor(totalPnl)}`}
              >
                <span className="truncate">{formatMoney(market, totalPnl)}</span>
                {totalPnlPct !== null && (
                  <span className="min-w-0 truncate text-xs font-medium text-muted">({formatPct(totalPnlPct)})</span>
                )}
              </div>
            </div>
          </div>
        </div>

        <p className="mt-4 text-xs text-muted">
          * XIRR: the annualized return on the capital you&apos;ve actually employed, accounting for when each
          deposit/withdrawal happened - the fair way to compare performance when you add money at different times.
        </p>
      </section>

      <section className="rounded-xl border border-border bg-panel p-5">
        <h2 className="mb-3.5 text-xs font-semibold uppercase tracking-wider text-muted">Positions</h2>
        {livePositions.length === 0 ? (
          <EmptyState>No open positions. Add a buy above.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-border text-xs text-muted">
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-left font-semibold">Symbol</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Qty</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Avg cost</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Live price</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Market value</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Unrealized P&amp;L</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Unrealized %</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">% of equity</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Days held</th>
                  <th scope="col" className="whitespace-nowrap px-3 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {livePositions.map((p) => {
                  const pctOfEquity = equity > 0 ? (p.marketValue / equity) * 100 : null;
                  const closing = closingSymbol === p.symbol;
                  return [
                    <tr key={p.symbol} className="border-b border-border/60">
                      <td className="whitespace-nowrap px-3 py-2.5 font-semibold">
                        <StockName market={market} symbol={p.symbol} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">{p.qty}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">{formatMoney(market, p.avgCost)}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        {p.currentPrice !== null ? formatMoney(market, p.currentPrice) : "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">{formatMoney(market, p.marketValue)}</td>
                      <td className={`whitespace-nowrap px-3 py-2.5 text-right ${colorFor(p.unrealizedPnlAbs)}`}>
                        {formatMoney(market, p.unrealizedPnlAbs)}
                      </td>
                      <td className={`whitespace-nowrap px-3 py-2.5 text-right ${p.unrealizedPnlPct !== null ? colorFor(p.unrealizedPnlPct) : "text-muted"}`}>
                        {formatPct(p.unrealizedPnlPct)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        {pctOfEquity !== null ? `${pctOfEquity.toFixed(1)}%` : "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">{p.daysHeld}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setClosingSymbol(closing ? null : p.symbol)}
                          className="rounded-md border border-border-strong bg-panel-alt px-2 py-1 text-xs font-medium hover:bg-panel"
                        >
                          Close
                        </button>
                      </td>
                    </tr>,
                    closing ? (
                      <tr key={`${p.symbol}-close`} className="border-b border-border/60">
                        <td colSpan={10} className="px-3 py-2.5">
                          <InlineSellForm
                            market={market}
                            symbol={p.symbol}
                            defaultQty={p.qty}
                            maxQty={p.qty}
                            onDone={() => setClosingSymbol(null)}
                          />
                        </td>
                      </tr>
                    ) : null,
                  ];
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
