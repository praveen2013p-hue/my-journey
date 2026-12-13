/**
 * Chart links for TradingView (Dec 2026 ask: "open the chart of that stock
 * directly from my website"). Pure helpers, no React, so both the chart
 * viewer and tests can use them.
 *
 * Two ways to see a chart:
 *  - the in-site viewer: TradingView's free chart widget in an iframe
 *    (no login, TradingView's own data);
 *  - the full chart in Praveen's own signed-in TradingView (his layouts,
 *    his Pine indicators) in a new tab, using his saved layout id.
 *
 * TradingView doesn't license NSE to its free widget, so the small chart
 * shows the BSE listing of an NSE stock (see widgetTarget). The free widget
 * can never load a personal account's layouts or indicators; the "Open my
 * TradingView chart" button does that on tradingview.com.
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

/**
 * Pulls the layout id out of whatever Praveen pastes from TradingView: the
 * whole chart link ("https://in.tradingview.com/chart/AbCd1234/?symbol=...")
 * or just the id ("AbCd1234"). Null if it doesn't look like one.
 */
export function parseLayoutId(raw: string | null | undefined): string | null {
  const text = (raw ?? "").trim();
  if (!text) return null;
  const fromLink = text.match(/tradingview\.com\/chart\/([A-Za-z0-9]+)/i);
  const id = fromLink ? fromLink[1] : text;
  return /^[A-Za-z0-9]{6,16}$/.test(id) ? id : null;
}

/**
 * Full chart in the user's own signed-in TradingView, new tab (BRIEF.md
 * §14.1). With a saved layout id it opens that layout - his indicators,
 * drawings and colours - switched to this stock.
 */
export function tradingViewChartUrl(t: ChartTarget, layoutId?: string | null): string {
  const id = parseLayoutId(layoutId);
  const path = id ? `chart/${id}/` : "chart/";
  return `https://www.tradingview.com/${path}?symbol=${encodeURIComponent(chartSymbol(t))}`;
}

export function isIndian(t: ChartTarget): boolean {
  return t.exchange === "NSE" || t.exchange === "BSE";
}

/**
 * What the small in-site chart actually loads. TradingView refuses NSE in
 * charts embedded on other websites ("Invalid symbol - only available on
 * TradingView", checked Dec 2026), but BSE works, so Indian stocks always
 * show their BSE listing there (same ticker for almost every stock).
 */
export function widgetTarget(t: ChartTarget): ChartTarget {
  return t.exchange === "NSE" ? { exchange: "BSE", ticker: t.ticker } : t;
}

export type ChartInterval = "15" | "60" | "D" | "W" | "M";

export const CHART_INTERVALS: Array<{ value: ChartInterval; label: string }> = [
  { value: "15", label: "15m" },
  { value: "60", label: "1h" },
  { value: "D", label: "Day" },
  { value: "W", label: "Week" },
  { value: "M", label: "Month" },
];

/** BSE in the free chart is end-of-day data: only Day, Week and Month work. */
export function intervalsFor(t: ChartTarget): Array<{ value: ChartInterval; label: string }> {
  return isIndian(t) ? CHART_INTERVALS.filter((i) => i.value === "D" || i.value === "W" || i.value === "M") : CHART_INTERVALS;
}

export function usableInterval(t: ChartTarget, interval: ChartInterval): ChartInterval {
  return intervalsFor(t).some((i) => i.value === interval) ? interval : "D";
}

/**
 * TradingView's free embeddable chart, built exactly the way its own embed
 * script (embed-widget-advanced-chart.js) builds the iframe: settings as
 * JSON in the #hash, only `locale` in the query. The old
 * s.tradingview.com/widgetembed/?symbol=... form now ignores the query and
 * shows its default (AAPL with a US watchlist).
 */
export function chartWidgetUrl(t: ChartTarget, opts: { interval: ChartInterval; theme: "dark" | "light"; timezone: string }): string {
  const shown = widgetTarget(t);
  const settings = {
    symbol: chartSymbol(shown),
    interval: usableInterval(t, opts.interval),
    timezone: opts.timezone,
    theme: opts.theme,
    style: "1", // candles
    locale: "en",
    autosize: true,
    withdateranges: true,
    hide_side_toolbar: false,
    allow_symbol_change: true,
    save_image: false,
    details: false,
    hotlist: false,
    calendar: false,
    support_host: "https://www.tradingview.com",
  };
  const { locale, ...hash } = settings;
  return `https://www.tradingview-widget.com/embed-widget/advanced-chart/?locale=${locale}#${encodeURIComponent(JSON.stringify(hash))}`;
}
