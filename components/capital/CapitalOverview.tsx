"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Chip } from "@/components/Chip";
import { EmptyState } from "@/components/EmptyState";
import { computeXirrForCapitalTracker } from "@/lib/capital-ledger";
import type { CapitalTrackerPositionRow } from "@/lib/capital-tracker-data";
import type { CashFlowRow } from "@/lib/db/schema-types";
import { formatMoney, formatPct } from "@/lib/format-money";
import { quoteKey, useQuotes } from "@/lib/use-quotes";

function colorFor(value: number): string {
  return value > 0 ? "text-pos" : value < 0 ? "text-neg" : "text-muted";
}

function CloseTradeForm({ symbol, maxQty, onDone }: { symbol: string; maxQty: number; onDone: () => void }) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const date = String(data.get("date") ?? "");
    const qty = Number(data.get("qty"));
    const price = Number(data.get("price"));
    const feesRaw = String(data.get("fees") ?? "").trim();

    if (!date || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price <= 0) {
      setError("Enter a valid date, quantity and price.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/trade-executions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, symbol, side: "sell", qty, price, fees: feesRaw || null }),
      });
      if (!res.ok) throw new Error("Couldn't close the trade.");
      router.refresh();
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-wrap items-end gap-2 rounded-lg border border-border-strong bg-panel-alt p-2.5"
    >
      <label className="text-[10px] text-muted">
        Sell date
        <input
          type="date"
          name="date"
          required
          className="mt-0.5 block min-h-[36px] w-36 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
        />
      </label>
      <label className="text-[10px] text-muted">
        Qty
        <input
          type="number"
          step="any"
          min="0"
          max={maxQty}
          name="qty"
          required
          defaultValue={maxQty}
          className="mt-0.5 block min-h-[36px] w-20 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
        />
      </label>
      <label className="text-[10px] text-muted">
        Sell price
        <input
          type="number"
          step="any"
          min="0"
          name="price"
          required
          className="mt-0.5 block min-h-[36px] w-24 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
        />
      </label>
      <label className="text-[10px] text-muted">
        Fees
        <input
          type="number"
          step="any"
          min="0"
          name="fees"
          className="mt-0.5 block min-h-[36px] w-20 rounded-md border border-border-strong bg-field px-2 text-sm text-text"
        />
      </label>
      <button
        type="submit"
        disabled={submitting}
        className="min-h-[36px] rounded-md border border-gold bg-gold px-2.5 text-sm font-semibold text-bg hover:bg-gold-hover disabled:opacity-60"
      >
        {submitting ? "Saving…" : "Confirm sell"}
      </button>
      <button type="button" onClick={onDone} className="text-xs text-muted hover:text-text">
        Cancel
      </button>
      {error && <span className="text-xs text-neg">{error}</span>}
    </form>
  );
}

/**
 * Single useQuotes() call shared by the hero equity/XIRR figures and the
 * positions table, so live-priced equity and each row's live price/
 * unrealized P&L come from the same poll instead of two components each
 * polling the same symbols independently.
 */
export function CapitalOverview({
  positions,
  cashFlows,
  cashBalance,
  netContributions,
}: {
  positions: CapitalTrackerPositionRow[];
  cashFlows: CashFlowRow[];
  cashBalance: number;
  netContributions: number;
}) {
  const [closingSymbol, setClosingSymbol] = useState<string | null>(null);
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
  const todayIso = new Date().toISOString().slice(0, 10);
  const xirrPct = computeXirrForCapitalTracker(cashFlows, equity, todayIso);

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-xl border border-border bg-panel p-5 shadow-md" aria-label="Capital overview">
        <h2 className="mb-3.5 text-xs font-semibold uppercase tracking-wider text-muted">Overview</h2>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-4">
            {/* Hero: the one number everything else supports */}
            <div className="min-w-0">
              <div className="text-xs text-muted">Equity</div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <span className="truncate text-[34px] font-semibold leading-none tabular-nums" title={formatMoney("US", equity)}>
                  {formatMoney("US", equity)}
                </span>
                <Chip variant={xirrPct !== null ? (xirrPct >= 0 ? "green" : "red") : "neutral"}>
                  {xirrPct !== null ? `${formatPct(xirrPct)} XIRR` : "XIRR —"}
                </Chip>
              </div>
            </div>

            {/* Secondary: what built the hero number - the absolute-return way */}
            <div className="grid grid-cols-2 gap-4 border-t border-border pt-3.5">
              <div className="min-w-0">
                <div className="text-xs text-muted">Net contributions</div>
                <div className="mt-0.5 truncate text-lg font-semibold tabular-nums" title={formatMoney("US", netContributions)}>
                  {formatMoney("US", netContributions)}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-xs text-muted">Absolute return</div>
                <div
                  className={`mt-0.5 flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-lg font-semibold tabular-nums ${totalPnl !== null ? colorFor(totalPnl) : "text-muted"}`}
                >
                  <span className="truncate">{totalPnl !== null ? formatMoney("US", totalPnl) : "—"}</span>
                  {totalPnlPct !== null && (
                    <span className="min-w-0 truncate text-xs font-medium text-muted">({formatPct(totalPnlPct)})</span>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-border-strong bg-panel-alt p-3">
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">Breakdown</div>
              <div className="grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-muted">Cash</div>
                  <div className="mt-0.5 truncate text-[17px] font-semibold tabular-nums">{formatMoney("US", cashBalance)}</div>
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-muted">Positions value</div>
                  <div className="mt-0.5 truncate text-[17px] font-semibold tabular-nums">{formatMoney("US", positionsValue)}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex min-w-0 flex-col justify-center gap-2 rounded-lg border border-border-strong bg-panel-alt p-4 text-xs text-muted">
            <p>
              <b className="text-text">XIRR</b> annualizes your return across every deposit, each at its own date -
              the fair way to compare performance when you add money at different times.
            </p>
            <p>
              <b className="text-text">Absolute return</b> is simply current equity minus what you&apos;ve put in -
              no adjustment for timing.
            </p>
          </div>
        </div>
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
                  <th className="whitespace-nowrap px-3 py-2.5 text-left font-semibold">Symbol</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Qty</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Avg cost</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Live price</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Market value</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Unrealized P&amp;L</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Unrealized %</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">% of equity</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Days held</th>
                  <th className="whitespace-nowrap px-3 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {livePositions.map((p) => {
                  const pctOfEquity = equity > 0 ? (p.marketValue / equity) * 100 : null;
                  const closing = closingSymbol === p.symbol;
                  return [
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
                          <CloseTradeForm symbol={p.symbol} maxQty={p.qty} onDone={() => setClosingSymbol(null)} />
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
