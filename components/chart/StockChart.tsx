"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { IChartApi, ISeriesApi, SeriesType, Time, UTCTimestamp } from "lightweight-charts";
import { CloseIcon, ExternalLinkIcon } from "@/components/icons";
import { cssVar, useLookVersion, withAlpha } from "@/lib/chart-colors";
import type { Market, TradeExecutionRow } from "@/lib/db/schema-types";
import { isPrivacyOn, onPrivacyChange } from "@/lib/privacy";
import {
  barForTrade,
  CHART_RANGES,
  heldAverage,
  MARKET_TZ,
  RANGE_CONFIG,
  tzOffsetSeconds,
  type Candle,
  type ChartRange,
  type ChartTrade,
  type StockChartResponse,
} from "@/lib/stock-chart";
import { stockChartTarget, tradingViewChartUrl } from "@/lib/tv-chart";
import { myTvLayout } from "@/lib/tv-layout-client";
import { openChart } from "@/components/chart/ChartViewer";

/*
 * Our own "site chart", drawn from Yahoo candles (/api/stock-chart): live
 * NSE prices, candles or a line, volume, the user's own buys/sells as
 * markers and the average buy price of what is still held.
 *
 * Since Dec 13 2026 ("i want chart to open in the website itself from
 * trading view") a stock name opens the TradingView pop-up
 * (ChartViewer.tsx); this chart is its "Site chart" button, the fallback
 * when TradingView's embed says "Invalid symbol".
 *
 * Market Business pages mount <StockChartHost market executions/> so their
 * site chart shows his trades; the app layout mounts one without a market
 * for every other page, which steps aside for a page's own host.
 */

const OPEN_EVENT = "mj:open-stock-chart";
const RANGE_KEY = "mj.stockchart.range";
const STYLE_KEY = "mj.stockchart.style";

type Style = "candles" | "line";

export function openStockChart(market: Market, symbol: string): void {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { market, symbol } }));
}

/** Markets whose page mounted its own host (with trades); the layout's host leaves those alone. */
const pageHosts = new Map<Market, number>();

/** A stock name that opens its TradingView chart inside the site. Looks like the bold symbol it replaces, with a faint underline on hover. */
export function StockName({ market, symbol, className }: { market: Market; symbol: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        openChart(stockChartTarget(market, symbol));
      }}
      title={`Show ${symbol} chart`}
      aria-label={`Show ${symbol} chart`}
      className={`mj-stock-name inline-flex items-center gap-1 rounded font-semibold text-gold-light decoration-gold/50 underline-offset-4 hover:underline focus-visible:underline ${className ?? ""}`}
    >
      {symbol}
      <svg aria-hidden="true" viewBox="0 0 16 16" width="12" height="12" className="opacity-60">
        <path d="M2 12l3.5-4 3 2.5L14 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

function readPref<T extends string>(key: string, ok: (v: string) => boolean, fallback: T): T {
  try {
    const v = window.localStorage.getItem(key);
    if (v && ok(v)) return v as T;
  } catch {
    /* private mode */
  }
  return fallback;
}
function writePref(key: string, v: string) {
  try {
    window.localStorage.setItem(key, v);
  } catch {
    /* private mode */
  }
}

function fmtPrice(market: Market, n: number): string {
  return n.toLocaleString(market === "IN" ? "en-IN" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtVol(n: number | null): string {
  if (n === null) return "—";
  if (n >= 1e7) return `${(n / 1e7).toFixed(2)} Cr`;
  if (n >= 1e5) return `${(n / 1e5).toFixed(2)} L`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

const NO_TRADES: TradeExecutionRow[] = [];

export function StockChartHost({ market, executions = NO_TRADES }: { market?: Market; executions?: TradeExecutionRow[] }) {
  const [open, setOpen] = useState<{ market: Market; symbol: string } | null>(null);
  const symbol = open?.symbol ?? null;

  useEffect(() => {
    if (!market) return;
    pageHosts.set(market, (pageHosts.get(market) ?? 0) + 1);
    return () => {
      const n = (pageHosts.get(market) ?? 1) - 1;
      if (n > 0) pageHosts.set(market, n);
      else pageHosts.delete(market);
    };
  }, [market]);

  useEffect(() => {
    function onOpen(e: Event) {
      const d = (e as CustomEvent<{ market: Market; symbol: string }>).detail;
      const mine = market ? d.market === market : !pageHosts.has(d.market);
      if (mine) setOpen({ market: d.market, symbol: d.symbol.toUpperCase() });
    }
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, [market]);

  useEffect(() => {
    if (!symbol) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [symbol]);

  const trades = useMemo<ChartTrade[]>(
    () =>
      symbol
        ? executions
            .filter((x) => x.symbol.toUpperCase() === symbol)
            .map((x) => ({ date: x.date, side: x.side, qty: Number(x.qty), price: Number(x.price) }))
        : [],
    [executions, symbol],
  );

  if (!open) return null;
  return <StockChartDialog key={`${open.market}:${open.symbol}`} market={open.market} symbol={open.symbol} trades={trades} onClose={() => setOpen(null)} />;
}

function StockChartDialog({
  market,
  symbol,
  trades,
  onClose,
}: {
  market: Market;
  symbol: string;
  trades: ChartTrade[];
  onClose: () => void;
}) {
  const [range, setRange] = useState<ChartRange>(() => readPref<ChartRange>(RANGE_KEY, (v) => v in RANGE_CONFIG, "6M"));
  const [style, setStyle] = useState<Style>(() => readPref<Style>(STYLE_KEY, (v) => v === "candles" || v === "line", "candles"));
  const reqKey = `${market}:${symbol}:${range}`;
  const [result, setResult] = useState<{ key: string; data: StockChartResponse | null; failed: boolean } | null>(null);
  const [privacy, setPrivacy] = useState(() => isPrivacyOn());
  const [hover, setHover] = useState<Candle | null>(null);
  const lookVersion = useLookVersion();
  const boxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => onPrivacyChange(setPrivacy), []);

  useEffect(() => {
    let alive = true;
    const key = `${market}:${symbol}:${range}`;
    fetch(`/api/stock-chart?market=${market}&symbol=${encodeURIComponent(symbol)}&range=${range}`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<StockChartResponse>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        if (alive) setResult({ key, data: d, failed: false });
      })
      .catch(() => {
        if (alive) setResult((prev) => ({ key, data: prev?.data ?? null, failed: true }));
      });
    return () => {
      alive = false;
    };
  }, [market, symbol, range]);

  const loading = result?.key !== reqKey;
  // Keep the previous range's data on screen (under the spinner) while the next one loads.
  const data = result?.data ?? null;
  const failed = !loading && !!result?.failed;
  const held = useMemo(() => heldAverage(trades), [trades]);
  const candles = useMemo(() => data?.candles ?? [], [data]);
  const shownRange: ChartRange = data?.range ?? range;

  // Draw the chart.
  useEffect(() => {
    const box = boxRef.current;
    if (!box || candles.length === 0) return;
    let chart: IChartApi | null = null;
    let ro: ResizeObserver | null = null;
    let cancelled = false;
    const tz = MARKET_TZ[market];
    const intraday = RANGE_CONFIG[shownRange].intraday;

    void import("lightweight-charts").then((lc) => {
      if (cancelled || !boxRef.current) return;
      const pos = cssVar("--color-pos", "#3FB37F");
      const neg = cssVar("--color-neg", "#E5534B");
      const gold = cssVar("--color-gold", "#C9A227");
      const muted = cssVar("--color-muted", "#A3A39E");
      const rule = cssVar("--color-border", "#2E3138");
      const text = cssVar("--color-text", "#E8E6E1");

      chart = lc.createChart(box, {
        width: box.clientWidth,
        height: box.clientHeight,
        layout: {
          background: { type: lc.ColorType.Solid, color: "transparent" },
          textColor: muted,
          fontSize: 11,
          attributionLogo: false,
        },
        grid: { vertLines: { visible: false }, horzLines: { color: withAlpha(rule, 0.6) } },
        rightPriceScale: { borderColor: rule, scaleMargins: { top: 0.08, bottom: 0.24 } },
        timeScale: { borderColor: rule, timeVisible: intraday, secondsVisible: false, rightOffset: 3 },
        crosshair: { mode: lc.CrosshairMode.Normal },
        localization: { priceFormatter: (n: number) => fmtPrice(market, n) },
        handleScroll: { vertTouchDrag: false },
      });

      // lightweight-charts prints UTC; shift to the exchange's own clock.
      const shift = (t: number) => (t + tzOffsetSeconds(t, tz)) as UTCTimestamp;
      const back = new Map<number, Candle>();
      for (const c of candles) back.set(shift(c.t), c);

      let main: ISeriesApi<SeriesType>;
      if (style === "candles") {
        main = chart.addSeries(lc.CandlestickSeries, {
          upColor: pos,
          downColor: neg,
          borderUpColor: pos,
          borderDownColor: neg,
          wickUpColor: pos,
          wickDownColor: neg,
          priceLineVisible: true,
          priceLineColor: withAlpha(text, 0.5),
        });
        main.setData(candles.map((c) => ({ time: shift(c.t), open: c.o, high: c.h, low: c.l, close: c.c })));
      } else {
        const up = candles[candles.length - 1].c >= candles[0].c;
        const col = up ? pos : neg;
        main = chart.addSeries(lc.AreaSeries, {
          lineColor: col,
          topColor: withAlpha(col, 0.28),
          bottomColor: withAlpha(col, 0.02),
          lineWidth: 2,
          priceLineVisible: true,
          priceLineColor: withAlpha(text, 0.5),
        });
        main.setData(candles.map((c) => ({ time: shift(c.t), value: c.c })));
      }

      const vol = chart.addSeries(lc.HistogramSeries, {
        priceScaleId: "vol",
        priceFormat: { type: "volume" },
        lastValueVisible: false,
        priceLineVisible: false,
      });
      chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
      vol.setData(
        candles
          .filter((c) => c.v !== null)
          .map((c) => ({ time: shift(c.t), value: c.v as number, color: withAlpha(c.c >= c.o ? pos : neg, 0.35) })),
      );

      // Average buy price of shares still held.
      if (held) {
        main.createPriceLine({
          price: held.avg,
          color: gold,
          lineWidth: 1,
          lineStyle: lc.LineStyle.Dashed,
          axisLabelVisible: !privacy,
          title: "Avg buy",
        });
      }

      // The user's own buys and sells on that stock.
      const markers = trades
        .map((t) => {
          const at = barForTrade(candles, t.date, tz);
          if (at === null) return null;
          const buy = t.side === "buy";
          return {
            time: shift(at) as Time,
            position: buy ? ("belowBar" as const) : ("aboveBar" as const),
            shape: buy ? ("arrowUp" as const) : ("arrowDown" as const),
            color: buy ? pos : neg,
            text: privacy ? (buy ? "B" : "S") : `${buy ? "B" : "S"} ${t.qty}`,
          };
        })
        .filter((m): m is NonNullable<typeof m> => m !== null)
        .sort((a, b) => Number(a.time) - Number(b.time));
      if (markers.length) lc.createSeriesMarkers(main, markers);

      chart.timeScale().fitContent();
      chart.subscribeCrosshairMove((p) => {
        setHover(p.time !== undefined ? (back.get(Number(p.time)) ?? null) : null);
      });

      ro = new ResizeObserver(() => {
        if (chart && boxRef.current) chart.applyOptions({ width: boxRef.current.clientWidth, height: boxRef.current.clientHeight });
      });
      ro.observe(box);
    });

    return () => {
      cancelled = true;
      ro?.disconnect();
      chart?.remove();
      setHover(null);
    };
  }, [candles, style, shownRange, market, trades, held, privacy, lookVersion]);

  const quote = data?.quote ?? null;
  const last = candles.length ? candles[candles.length - 1] : null;
  const price = quote?.price ?? last?.c ?? null;
  const prevClose = quote?.previousClose ?? null;
  const dayChange = price !== null && prevClose ? price - prevClose : null;
  const dayPct = dayChange !== null && prevClose ? (dayChange / prevClose) * 100 : null;
  const first = candles.length ? candles[0] : null;
  const rangePct = first && price !== null ? ((price - first.o) / first.o) * 100 : null;
  const pnlPct = held && price !== null ? ((price - held.avg) / held.avg) * 100 : null;
  const cur = market === "IN" ? "₹" : "$";
  const exchange = market === "IN" ? "NSE" : "US";
  const tvTarget = stockChartTarget(market, symbol);
  const tvUrl = tradingViewChartUrl(tvTarget, myTvLayout());
  const shown = hover ?? last;
  const lastTrades = [...trades].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 4);

  function pickRange(r: ChartRange) {
    setRange(r);
    writePref(RANGE_KEY, r);
  }
  function pickStyle(s: Style) {
    setStyle(s);
    writePref(STYLE_KEY, s);
  }

  const seg = (on: boolean) =>
    `min-h-[34px] rounded-md px-2.5 text-xs font-semibold transition-colors ${on ? "bg-gold text-bg" : "text-muted hover:text-text"}`;

  return (
    <div className="fixed inset-0 z-[80] flex items-stretch justify-center bg-black/70 p-0 backdrop-blur-sm md:items-center md:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${symbol} chart`}
        className="mj-chart-dialog flex h-full w-full max-w-6xl flex-col overflow-hidden border-border bg-panel shadow-2xl md:h-[88vh] md:rounded-2xl md:border"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: name, price, day change */}
        <div className="flex flex-wrap items-start gap-x-4 gap-y-2 border-b border-border px-3 py-3 md:px-5">
          <div className="mr-auto min-w-0">
            <div className="text-[11px] uppercase tracking-wider text-muted">
              {exchange} · Yahoo Finance{quote?.delayed !== false ? " · ~15 min delay" : ""}
            </div>
            <div className="flex flex-wrap items-baseline gap-x-3">
              <span className="truncate font-serif text-2xl font-semibold">{symbol}</span>
              {/* Market price is public data, not the user's money: stays visible in privacy mode, like exchange rates. */}
              <span data-privacy-skip className="text-xl font-semibold tabular-nums">
                {price !== null ? `${cur}${fmtPrice(market, price)}` : "—"}
              </span>
              {dayPct !== null && dayChange !== null && (
                <span data-privacy-skip className={`text-sm font-semibold tabular-nums ${dayChange >= 0 ? "text-pos" : "text-neg"}`}>
                  {dayChange >= 0 ? "+" : "−"}
                  {fmtPrice(market, Math.abs(dayChange))} ({dayPct >= 0 ? "+" : ""}
                  {dayPct.toFixed(2)}%) today
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                openChart(tvTarget);
              }}
              title="Back to the TradingView chart, here in the site"
              className="mj-press inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-border-strong bg-panel-alt px-3 text-xs font-semibold hover:bg-panel"
            >
              <span className="hidden sm:inline">TradingView</span> chart
            </button>
            <a
              href={tvUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mj-press inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-border-strong bg-panel-alt px-3 text-xs font-semibold hover:bg-panel"
              style={{ color: "var(--color-text)" }}
            >
              <ExternalLinkIcon width={15} height={15} /> <span className="hidden sm:inline">Open in</span> TV
            </a>
            <button
              type="button"
              aria-label="Close chart"
              onClick={onClose}
              className="mj-press flex h-10 w-10 items-center justify-center rounded-lg border border-border-strong bg-panel-alt hover:bg-panel"
            >
              <CloseIcon />
            </button>
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-2 px-3 pt-3 md:px-5">
          <div className="flex rounded-lg border border-border bg-panel-alt p-0.5" role="group" aria-label="Time range">
            {CHART_RANGES.map((r) => (
              <button key={r.value} type="button" onClick={() => pickRange(r.value)} aria-pressed={range === r.value} className={seg(range === r.value)}>
                {r.label}
              </button>
            ))}
          </div>
          <div className="flex rounded-lg border border-border bg-panel-alt p-0.5" role="group" aria-label="Chart style">
            <button type="button" onClick={() => pickStyle("candles")} aria-pressed={style === "candles"} className={seg(style === "candles")}>
              Candles
            </button>
            <button type="button" onClick={() => pickStyle("line")} aria-pressed={style === "line"} className={seg(style === "line")}>
              Line
            </button>
          </div>
          {rangePct !== null && (
            <span className={`ml-auto text-xs font-semibold tabular-nums ${rangePct >= 0 ? "text-pos" : "text-neg"}`}>
              {rangePct >= 0 ? "+" : ""}
              {rangePct.toFixed(1)}% in {shownRange}
            </span>
          )}
        </div>

        {/* OHLC readout for the bar under the finger/cursor */}
        <div data-privacy-skip className="flex min-h-[22px] flex-wrap gap-x-3 px-3 pt-2 text-[11px] tabular-nums text-muted md:px-5">
          {shown && (
            <>
              <span>
                O <b className="text-text">{fmtPrice(market, shown.o)}</b>
              </span>
              <span>
                H <b className="text-text">{fmtPrice(market, shown.h)}</b>
              </span>
              <span>
                L <b className="text-text">{fmtPrice(market, shown.l)}</b>
              </span>
              <span>
                C <b className={shown.c >= shown.o ? "text-pos" : "text-neg"}>{fmtPrice(market, shown.c)}</b>
              </span>
              <span>
                Vol <b className="text-text">{fmtVol(shown.v)}</b>
              </span>
            </>
          )}
        </div>

        {/* Chart */}
        <div className="relative min-h-[260px] flex-1 px-1 md:px-3">
          <div ref={boxRef} className="absolute inset-0" />
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-gold" aria-label="Loading chart" />
            </div>
          )}
          {!loading && (failed || candles.length === 0) && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center text-sm text-muted">
              <div>
                {failed ? "Couldn't load the chart right now." : `No price history found for ${symbol}${data?.providerSymbol ? ` (${data.providerSymbol})` : ""}.`}
              </div>
              <button type="button" onClick={() => pickRange(range === "6M" ? "1Y" : "6M")} className="rounded-md border border-border-strong bg-panel-alt px-3 py-1.5 text-xs font-semibold text-text">
                Try another range
              </button>
            </div>
          )}
        </div>

        {/* Your position + recent trades on this stock */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-t border-border px-3 py-2.5 text-xs md:px-5">
          {held ? (
            <span className="text-muted">
              You hold <b className="text-text">{privacy ? "••" : held.qty}</b> · avg buy{" "}
              <b className="text-text">
                {cur}
                {fmtPrice(market, held.avg)}
              </b>
              {pnlPct !== null && (
                <b className={`ml-1.5 ${pnlPct >= 0 ? "text-pos" : "text-neg"}`}>
                  {pnlPct >= 0 ? "+" : ""}
                  {pnlPct.toFixed(1)}%
                </b>
              )}
            </span>
          ) : (
            <span className="text-muted">{trades.length ? "No shares held now" : "No trades logged for this stock"}</span>
          )}
          {lastTrades.length > 0 && (
            <span className="flex flex-wrap gap-1.5">
              {lastTrades.map((t, i) => (
                <span
                  key={`${t.date}-${i}`}
                  className={`rounded-full border px-2 py-0.5 ${t.side === "buy" ? "border-pos-border bg-pos-wash text-pos" : "border-neg-border bg-neg-wash text-neg"}`}
                >
                  {t.side === "buy" ? "Bought" : "Sold"} {privacy ? "" : `${t.qty} `}· {t.date.slice(5)} ·{" "}
                  {cur}
                  {fmtPrice(market, t.price)}
                </span>
              ))}
            </span>
          )}
          <span className="ml-auto hidden text-muted md:inline">
            <span className="text-pos">▲</span> buy · <span className="text-neg">▼</span> sell · <span className="text-gold">- -</span> avg buy
          </span>
        </div>
      </div>
    </div>
  );
}
