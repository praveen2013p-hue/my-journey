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

function dayChange(q: { price: number; previousClose: number | null } | undefined): number | null {
  if (!q || !q.previousClose) return null;
  return ((q.price - q.previousClose) / q.previousClose) * 100;
}

/** Today's pulse across the watchlist: how many are up/down, the best and worst mover, the sector mix. */
function WatchlistPulse({ rows, changes }: { rows: WatchlistRow[]; changes: Map<string, number | null> }) {
  const moves = rows
    .map((r) => ({ r, chg: changes.get(`${r.market}:${r.ticker}`) ?? null }))
    .filter((m): m is { r: WatchlistRow; chg: number } => m.chg !== null);
  const up = moves.filter((m) => m.chg > 0).length;
  const down = moves.filter((m) => m.chg < 0).length;
  const sorted = [...moves].sort((a, b) => b.chg - a.chg);
  const sectors = new Map<string, number>();
  for (const r of rows) if (r.sector) sectors.set(r.sector, (sectors.get(r.sector) ?? 0) + 1);
  const topSectors = [...sectors.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const breadth = moves.length ? (up / moves.length) * 100 : null;
  return (
    <section className="mj-wealth-card grid gap-3 rounded-2xl border p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4" aria-label="Watchlist pulse">
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Watching</div>
        <div className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{rows.length}</div>
        <div className="text-[11px] text-muted">
          {rows.filter((r) => r.market === "IN").length} India · {rows.filter((r) => r.market === "US").length} US
        </div>
      </div>
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Today&apos;s breadth</div>
        {breadth === null ? (
          <div className="mt-2 text-xs text-muted">Waiting for live prices…</div>
        ) : (
          <>
            <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-neg-wash">
              <div className="mj-mix-seg h-full bg-pos" style={{ width: `${breadth}%` }} />
            </div>
            <div className="mt-1.5 text-[11px] text-muted">
              <span className="text-pos">{up} up</span> · <span className="text-neg">{down} down</span>
            </div>
          </>
        )}
      </div>
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Top movers</div>
        {sorted.length ? (
          <ul className="mt-1.5 space-y-0.5 text-xs">
            <li className="flex justify-between gap-2"><span className="truncate">{sorted[0].r.ticker}</span><span className={sorted[0].chg >= 0 ? "text-pos" : "text-neg"}>{sorted[0].chg >= 0 ? "+" : ""}{sorted[0].chg.toFixed(2)}%</span></li>
            {sorted.length > 1 && (
              <li className="flex justify-between gap-2"><span className="truncate">{sorted[sorted.length - 1].r.ticker}</span><span className={sorted[sorted.length - 1].chg >= 0 ? "text-pos" : "text-neg"}>{sorted[sorted.length - 1].chg >= 0 ? "+" : ""}{sorted[sorted.length - 1].chg.toFixed(2)}%</span></li>
            )}
          </ul>
        ) : (
          <div className="mt-2 text-xs text-muted">—</div>
        )}
      </div>
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">Sector mix</div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {topSectors.length ? topSectors.map(([name, n]) => (
            <span key={name} className="rounded-full border border-gold-border bg-gold-wash px-2 py-0.5 text-[11px] text-gold-light">{name} · {n}</span>
          )) : <span className="text-xs text-muted">—</span>}
        </div>
      </div>
    </section>
  );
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

  const changes = new Map(
    rows.map((r) => [
      `${r.market}:${r.ticker}`,
      r.providerSymbol ? dayChange(quotes.get(quoteKey(r.market, r.providerSymbol))) : null,
    ]),
  );

  return (
    <>
      <WatchlistPulse rows={rows} changes={changes} />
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
                className="whitespace-nowrap px-3 py-2.5 text-right text-xs font-semibold text-muted"
              >
                Day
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
                  <td className="whitespace-nowrap px-3 py-2.5 text-right text-sm tabular-nums">
                    {(() => {
                      const chg = changes.get(`${row.market}:${row.ticker}`) ?? null;
                      if (chg === null) return <span className="text-xs text-muted">—</span>;
                      return (
                        <span className={chg > 0 ? "text-pos" : chg < 0 ? "text-neg" : "text-muted"}>
                          {chg > 0 ? "+" : ""}
                          {chg.toFixed(2)}%
                        </span>
                      );
                    })()}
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
