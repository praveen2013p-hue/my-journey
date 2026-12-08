"use client";

import { Chip } from "@/components/Chip";
import { EmptyState } from "@/components/EmptyState";
import { ScrollHint } from "@/components/ScrollHint";
import { TradingViewLink } from "@/components/TradingViewLink";
import { AddToButton } from "@/components/trades/AddToButton";
import type { WatchlistRow } from "@/lib/watchlist-data";
import { quoteKey, useQuotes } from "@/lib/use-quotes";

function fmtNum(value: number | null, digits = 2): string {
  if (value === null || Number.isNaN(value)) return "—";
  return value.toLocaleString("en-IN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** Removing a ticker is just the same Watchlist toggle AddToButton exposes everywhere else - "Add to ▾" -> "Remove from Watchlist", not a separate control. */
export function WatchlistTable({ rows }: { rows: WatchlistRow[] }) {
  const quotes = useQuotes(
    rows.map((r) => ({ market: r.market, symbol: r.providerSymbol })),
  );

  if (rows.length === 0) {
    return (
      <EmptyState>
        No tickers watchlisted yet - use the &ldquo;Add to ▾&rdquo; menu on
        Breakouts/Pullbacks/Sectors to add one.
      </EmptyState>
    );
  }

  return (
    <>
      <ScrollHint />
      <div className="min-w-0 flex-1 overflow-x-auto rounded-xl border border-border bg-panel">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-border">
              <th
                scope="col"
                className="whitespace-nowrap px-3 py-2.5 text-left text-xs font-semibold text-muted"
              >
                Stock
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-3 py-2.5 text-left text-xs font-semibold text-muted"
              >
                Market
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-3 py-2.5 text-right text-xs font-semibold text-muted"
              >
                Live
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-3 py-2.5 text-left text-xs font-semibold text-muted"
              >
                Sector · Industry
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-3 py-2.5 text-left text-xs font-semibold text-muted"
              >
                Added
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-3 py-2.5 text-left text-xs font-semibold text-muted"
              >
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const q = row.providerSymbol
                ? quotes.get(quoteKey(row.market, row.providerSymbol))
                : undefined;
              return (
                <tr
                  key={`${row.market}:${row.ticker}`}
                  className="border-b border-row-border hover:bg-panel-alt"
                >
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <TradingViewLink
                      exchange={row.exchange}
                      ticker={row.ticker}
                      stopPropagation={false}
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <Chip variant="neutral">{row.market}</Chip>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">
                    {row.providerSymbol === null ? (
                      <span className="text-xs text-muted">unavailable</span>
                    ) : q === undefined ? (
                      <span className="text-xs text-muted">…</span>
                    ) : (
                      fmtNum(q.price)
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-xs text-muted">
                    {row.sector ?? "—"}
                    {row.industry ? ` · ${row.industry}` : ""}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-xs text-muted">
                    {new Date(row.addedAt).toLocaleDateString("en-IN")}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <AddToButton
                      market={row.market}
                      ticker={row.ticker}
                      alertId={null}
                      defaultPrice={q?.price ?? null}
                      exchange={row.exchange}
                      sector={row.sector}
                      industry={row.industry}
                      initialWatchlisted
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
