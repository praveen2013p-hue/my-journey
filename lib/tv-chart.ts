/**
 * Chart links for TradingView (Dec 2026 ask: "open the chart of that stock
 * directly from my website"). Pure helpers, no React, so both the chart
 * viewer and tests can use them.
 *
 * Two ways to see a chart:
 *  - the in-site viewer: TradingView's free chart widget in an iframe
 *    (no login, TradingView's own data);
 *  - the full chart in Praveen's own signed-in TradingView (his layouts,
 *    his Pine indicators) in a new tab.
 *
 * TradingView doesn't license every exchange to its free widget. If NSE
 * shows "only available on TradingView", the viewer offers BSE for the
 * same company (same ticker for almost every large NSE stock).
 */

export interface ChartTarget {
  exchange: string;
  ticker: string;
}

/** Normalises what a user types or a webhook sends: "nse:sbin", "SBIN", "BATS:AMGN", "sbin.ns". */
export function parseChartQuery(raw: string, defaultExchange = "NSE"): ChartTarget | null {
  const text = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!text) return null;
  const colon = text.indexOf(":");
  if (colon > 0) {
    const exchange = text.slice(0, colon);
    const ticker = text.slice(colon + 1);
    if (!isSafePart(exchange) || !isSafePart(ticker)) return null;
    return { exchange, ticker };
  }
  // Yahoo-style suffixes people paste from elsewhere on the site.
  if (text.endsWith(".NS")) return safe({ exchange: "NSE", ticker: text.slice(0, -3) });
  if (text.endsWith(".BO")) return safe({ exchange: "BSE", ticker: text.slice(0, -3) });
  return safe({ exchange: defaultExchange.toUpperCase(), ticker: text });
}

function safe(t: ChartTarget): ChartTarget | null {
  return isSafePart(t.exchange) && isSafePart(t.ticker) ? t : null;
}

/** Letters, digits and the few symbols real tickers use (M&M, BAJAJ_AUTO, BRK.B, NIFTY-1!). */
function isSafePart(part: string): boolean {
  return /^[A-Z0-9&._!\-]{1,30}$/.test(part);
}

export function chartSymbol(t: ChartTarget): string {
  return `${t.exchange}:${t.ticker}`;
}

/** The other Indian exchange for the same company, if any. */
export function alternateExchange(t: ChartTarget): ChartTarget | null {
  if (t.exchange === "NSE") return { exchange: "BSE", ticker: t.ticker };
  if (t.exchange === "BSE") return { exchange: "NSE", ticker: t.ticker };
  return null;
}

/** Full chart in the user's own signed-in TradingView, new tab (BRIEF.md §14.1). */
export function tradingViewChartUrl(t: ChartTarget): string {
  return `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(chartSymbol(t))}`;
}

export type ChartInterval = "15" | "60" | "D" | "W" | "M";

export const CHART_INTERVALS: Array<{ value: ChartInterval; label: string }> = [
  { value: "15", label: "15m" },
  { value: "60", label: "1h" },
  { value: "D", label: "Day" },
  { value: "W", label: "Week" },
  { value: "M", label: "Month" },
];

/** TradingView's free embeddable chart (the URL its own embed script builds). */
export function chartWidgetUrl(t: ChartTarget, opts: { interval: ChartInterval; theme: "dark" | "light"; timezone: string }): string {
  const params = new URLSearchParams({
    symbol: chartSymbol(t),
    interval: opts.interval,
    theme: opts.theme,
    style: "1", // candles
    timezone: opts.timezone,
    locale: "en",
    withdateranges: "1",
    hide_side_toolbar: "0",
    allow_symbol_change: "1",
    symboledit: "1",
    saveimage: "0",
    details: "0",
    hotlist: "0",
    calendar: "0",
  });
  return `https://s.tradingview.com/widgetembed/?${params.toString()}`;
}
