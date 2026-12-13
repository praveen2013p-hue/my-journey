"use client";

import { useEffect, useState } from "react";
import { ChartIcon, CloseIcon, ExternalLinkIcon } from "@/components/icons";
import {
  CHART_INTERVALS,
  chartSymbol,
  chartWidgetUrl,
  intervalsFor,
  isIndian,
  siteChartFor,
  tradingViewChartUrl,
  usableInterval,
  widgetTarget,
  type ChartInterval,
  type ChartTarget,
} from "@/lib/tv-chart";
import { currentTheme } from "@/lib/theme-client";
import { setMyTvLayout } from "@/lib/tv-layout-client";
import { openStockChart } from "@/components/chart/StockChart";

/*
 * One chart pop-up for the whole site. Any page opens it with
 * openChart({ exchange, ticker }) - no provider to wrap pages in - and it
 * shows TradingView's free chart widget inside the site (BSE for Indian
 * stocks - TradingView refuses NSE there). Every stock click on the site
 * lands here (Dec 13 2026: "i want chart to open in the website itself").
 * Small secondary buttons open his own TradingView layout (Settings >
 * Trading data) or plain TradingView in a new tab, and "Site chart" swaps to
 * our own Yahoo-drawn chart (components/chart/StockChart.tsx) for when the
 * widget says "Invalid symbol" or he wants his buys/sells and live prices.
 */

const OPEN_EVENT = "mj:open-chart";
const INTERVAL_KEY = "mj.chart.interval";

export function openChart(target: ChartTarget, interval?: ChartInterval): void {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { target, interval } }));
}

function savedInterval(): ChartInterval {
  try {
    const v = window.localStorage.getItem(INTERVAL_KEY);
    if (v && CHART_INTERVALS.some((i) => i.value === v)) return v as ChartInterval;
  } catch {
    /* private mode */
  }
  return "D";
}

// The site-wide `a { color }` rule is unlayered and beats Tailwind's text-* on links.
const secondary =
  "mj-press inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-border-strong bg-panel-alt px-2.5 text-xs font-semibold hover:bg-panel";
const secondaryStyle = { color: "var(--color-text)" } as const;

export function ChartViewer({ layoutId }: { layoutId: string | null }) {
  const [target, setTarget] = useState<ChartTarget | null>(null);
  const [interval, setChartInterval] = useState<ChartInterval>("D");
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    setMyTvLayout(layoutId);
  }, [layoutId]);

  useEffect(() => {
    function onOpen(e: Event) {
      const detail = (e as CustomEvent<{ target: ChartTarget; interval?: ChartInterval }>).detail;
      setTheme(currentTheme());
      setChartInterval(detail.interval ?? savedInterval());
      setTarget(detail.target);
    }
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!target) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTarget(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [target]);

  if (!target) return null;
  const indian = isIndian(target);
  const shown = widgetTarget(target);
  const shownInterval = usableInterval(target, interval);
  const site = siteChartFor(target);

  function pickInterval(v: ChartInterval) {
    setChartInterval(v);
    try {
      window.localStorage.setItem(INTERVAL_KEY, v);
    } catch {
      /* private mode */
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-stretch justify-center bg-black/70 p-0 backdrop-blur-sm md:items-center md:p-6" onClick={() => setTarget(null)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${chartSymbol(target)} chart`}
        className="mj-chart-dialog flex h-full w-full max-w-6xl flex-col overflow-hidden border-border bg-panel shadow-2xl md:h-[86vh] md:rounded-2xl md:border"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2.5 md:px-4">
          <div className="mr-auto min-w-0">
            <div className="text-[11px] uppercase tracking-wider text-muted">{target.exchange}</div>
            <div className="truncate font-serif text-xl font-semibold">{target.ticker}</div>
          </div>
          <div className="flex rounded-lg border border-border bg-panel-alt p-0.5" role="group" aria-label="Time frame">
            {intervalsFor(target).map((i) => (
              <button
                key={i.value}
                type="button"
                onClick={() => pickInterval(i.value)}
                aria-pressed={shownInterval === i.value}
                className={`min-h-[36px] rounded-md px-2.5 text-xs font-semibold ${shownInterval === i.value ? "bg-gold text-bg" : "text-muted hover:text-text"}`}
              >
                {i.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            {layoutId && (
              <a href={tradingViewChartUrl(target, layoutId)} target="_blank" rel="noopener noreferrer" className={secondary} style={secondaryStyle} title="Opens your own TradingView layout in a new tab">
                <ExternalLinkIcon width={14} height={14} /> My layout
              </a>
            )}
            <a href={tradingViewChartUrl(target)} target="_blank" rel="noopener noreferrer" className={secondary} style={secondaryStyle} title="Opens TradingView in a new tab">
              <ExternalLinkIcon width={14} height={14} /> TradingView
            </a>
            {site && (
              <button
                type="button"
                className={secondary}
                style={secondaryStyle}
                title="Our own chart: live prices, your buys and sells"
                onClick={() => {
                  setTarget(null);
                  openStockChart(site.market, site.symbol);
                }}
              >
                <ChartIcon width={14} height={14} /> Site chart
              </button>
            )}
          </div>
          <button
            type="button"
            aria-label="Close chart"
            onClick={() => setTarget(null)}
            className="mj-press flex h-10 w-10 items-center justify-center rounded-lg border border-border-strong bg-panel-alt hover:bg-panel"
          >
            <CloseIcon />
          </button>
        </div>
        <iframe
          key={`${chartSymbol(shown)}-${shownInterval}-${theme}`}
          title={`${chartSymbol(shown)} TradingView chart`}
          src={chartWidgetUrl(target, { interval: shownInterval, theme, timezone: "Asia/Kolkata" })}
          className="min-h-0 w-full flex-1 border-0 bg-panel-alt"
          referrerPolicy="origin"
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms"
        />
        <p className="border-t border-border px-4 py-2 text-[11px] leading-relaxed text-muted">
          {indian ? (
            <>
              <b className="text-text">India charts are BSE, end of day</b> (TradingView doesn&apos;t allow NSE on other websites).{" "}
            </>
          ) : null}
          {site ? (
            <>
              Says &ldquo;Invalid symbol&rdquo;? Tap <b>Site chart</b>.{" "}
            </>
          ) : null}
          {layoutId ? (
            <>
              <b>My layout</b> opens {chartSymbol(target)} with your own indicators on tradingview.com.
            </>
          ) : (
            <>
              For your own indicators,{" "}
              <a href="/settings#trading" className="font-semibold underline" onClick={() => setTarget(null)}>
                save your TradingView layout in Settings
              </a>
              .
            </>
          )}
        </p>
      </div>
    </div>
  );
}
