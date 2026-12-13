"use client";

import { openChart } from "@/components/chart/ChartViewer";
import { ChartIcon } from "@/components/icons";
import { tradingViewChartUrl } from "@/lib/tv-chart";
import { openMyLayout, pointAtMyLayout } from "@/lib/tv-layout-client";

/** BRIEF.md §14.1: opens in a NEW tab, in the user's own signed-in TradingView (the saved layout once the page has loaded it). */
function tradingViewUrl(exchange: string, ticker: string): string {
  return tradingViewChartUrl({ exchange, ticker });
}

/**
 * Small chart button. With a saved TradingView layout (Settings > Trading data) it opens that
 * layout on tradingview.com for this stock; without one, the in-site chart pop-up
 * (components/chart/ChartViewer.tsx).
 */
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
        const target = { exchange: exchange.toUpperCase(), ticker: ticker.toUpperCase() };
        if (!openMyLayout(target)) openChart(target);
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

export function TradingViewLink({
  exchange,
  ticker,
  className,
  stopPropagation = true,
  showChartButton = true,
}: {
  exchange: string;
  ticker: string;
  className?: string;
  stopPropagation?: boolean;
  /** Dec 2026: a chart icon next to every ticker opens the chart inside the site. */
  showChartButton?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-0.5">
      <a
        href={tradingViewUrl(exchange, ticker)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${ticker} chart in TradingView`}
        onMouseDown={(e) => pointAtMyLayout(e.currentTarget, { exchange, ticker })}
        onKeyDown={(e) => pointAtMyLayout(e.currentTarget, { exchange, ticker })}
        onClick={(e) => {
          pointAtMyLayout(e.currentTarget, { exchange, ticker });
          if (stopPropagation) e.stopPropagation();
        }}
        className={`inline-flex items-center gap-1 font-semibold text-gold-light hover:text-gold-hover hover:underline ${className ?? ""}`}
      >
        {ticker} <span aria-hidden="true">↗</span>
      </a>
      {showChartButton && <ChartButton exchange={exchange} ticker={ticker} />}
    </span>
  );
}
