"use client";

import { openChart } from "@/components/chart/ChartViewer";
import { ChartIcon } from "@/components/icons";

/*
 * Dec 13 2026 ("i want chart to open in the website itself from trading
 * view"): every ticker and chart icon opens the TradingView pop-up inside
 * the site (components/chart/ChartViewer.tsx). Nothing opens a new tab on
 * its own; the pop-up has small "My layout" / "TradingView" buttons for that.
 */

function show(exchange: string, ticker: string) {
  openChart({ exchange: exchange.toUpperCase(), ticker: ticker.toUpperCase() });
}

/** Small chart button that opens the in-site TradingView chart. */
export function ChartButton({
  exchange,
  ticker,
  label,
  className,
}: {
  exchange: string;
  ticker: string;
  /** Visible text; icon-only when left out. */
  label?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        show(exchange, ticker);
      }}
      aria-label={`Show ${ticker} chart`}
      title="Show chart"
      className={`mj-press inline-flex items-center justify-center gap-1.5 rounded-md text-muted hover:text-gold-light ${label ? "min-h-[36px] border border-border-strong bg-panel-alt px-2.5 text-xs font-semibold text-text hover:bg-panel" : "h-7 w-7"} ${className ?? ""}`}
    >
      <ChartIcon width={label ? 16 : 17} height={label ? 16 : 17} />
      {label}
    </button>
  );
}

/** A ticker that opens its TradingView chart inside the site, with a small chart mark after it. */
export function TradingViewLink({
  exchange,
  ticker,
  className,
  stopPropagation = true,
}: {
  exchange: string;
  ticker: string;
  className?: string;
  stopPropagation?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        if (stopPropagation) e.stopPropagation();
        show(exchange, ticker);
      }}
      aria-label={`Show ${ticker} chart`}
      title="Show chart"
      className={`mj-press inline-flex items-center gap-1 rounded font-semibold text-gold-light decoration-gold/50 underline-offset-4 hover:text-gold-hover hover:underline ${className ?? ""}`}
    >
      {ticker}
      <ChartIcon width={14} height={14} aria-hidden="true" className="opacity-70" />
    </button>
  );
}
