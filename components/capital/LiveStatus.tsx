"use client";

import type { Market } from "@/lib/db/schema-types";
import { isMarketOpen } from "@/lib/market-hours";

/**
 * One line under the open-trades totals saying how fresh the live prices
 * are: a pulsing green dot while the market is open and prices are coming
 * in (refreshed every 45 s and whenever you come back to the tab), grey
 * "last price" once the market has closed, plus a manual refresh.
 */
export function LiveStatus({
  market,
  updatedAt,
  refreshing,
  stale,
  onRefresh,
}: {
  market: Market;
  updatedAt: Date | null;
  refreshing: boolean;
  stale: boolean;
  onRefresh: () => void;
}) {
  const exchange = market === "IN" ? "NSE" : "US market";
  // Only decided on the client (updatedAt is null during server render), so no hydration mismatch.
  const open = updatedAt ? isMarketOpen(market, updatedAt) : null;
  const time = updatedAt?.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", second: "2-digit" });

  let text: string;
  if (!updatedAt) text = "Getting live prices…";
  else if (open) text = `Live · ${exchange} open · updated ${time}`;
  else text = `${exchange} closed · showing last traded price · checked ${time}`;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-xs text-muted" data-privacy-skip>
      <span className="inline-flex items-center gap-1.5" aria-live="polite">
        <span
          className={`live-dot ${open ? "live-dot-on" : ""} ${stale ? "live-dot-stale" : ""}`}
          aria-hidden="true"
        />
        {text}
      </span>
      <span className="max-sm:hidden">
        {market === "IN" ? "Yahoo prices, about 15 min delayed" : "Yahoo prices"}
        {open ? " · refreshes every 45 s" : ""}
        {stale ? " · some prices are older (source didn't answer)" : ""}
      </span>
      <button
        type="button"
        onClick={onRefresh}
        disabled={refreshing}
        className="ml-auto rounded-md border border-border-strong bg-panel-alt px-2 py-0.5 text-xs font-medium text-text hover:bg-panel disabled:opacity-60"
      >
        {refreshing ? "Refreshing…" : "↻ Refresh"}
      </button>
    </div>
  );
}
