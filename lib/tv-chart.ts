/**
 * Chart links for TradingView (Dec 2026 ask: "open the chart of that stock
 * directly from my website"). Pure helpers, no React, so both the chart
 * viewer and tests can use them.
 *
 * Every stock click opens the in-site viewer: TradingView's free chart
 * widget in an iframe (no login, TradingView's own data). Dec 13 2026 ask:
 * "i want chart to open in the website itself" - so nothing opens a new tab
 * on its own any more. From the pop-up, small buttons still open the full
 * chart in Praveen's own signed-in TradingView (his layout, his Pine
 * indicators) in a new tab, using his saved layout id.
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

/**
 * TradingView's own name for a stock (checked on tradingview.com, Dec 2026):
 *  - NSE keeps "&" but spells "-" as "_": NSE:M&M, NSE:BAJAJ_AUTO;
 *  - BSE spells both as "_": BSE:M_M, BSE:BAJAJ_AUTO, BSE:M_MFIN;
 *  - US class shares use a dot: BRK-B (Yahoo style) is BRK.B.
 * With no exchange (US stocks saved as plain tickers) TradingView picks the
 * main listing itself.
 */
export function tvTicker(t: ChartTarget): string {
  if (t.exchange === "NSE") return t.ticker.replace(/-/g, "_");
  if (t.exchange === "BSE") return t.ticker.replace(/[&-]/g, "_");
  if (isUsExchange(t.exchange)) return t.ticker.replace(/-/g, ".");
  return t.ticker;
}

export function chartSymbol(t: ChartTarget): string {
  return t.exchange ? `${t.exchange}:${tvTicker(t)}` : tvTicker(t);
}

const US_EXCHANGES = new Set(["", "NASDAQ", "NYSE", "AMEX", "NYSEARCA", "ARCA", "BATS", "CBOE", "OTC"]);

export function isUsExchange(exchange: string): boolean {
  return US_EXCHANGES.has(exchange);
}

/**
 * Where a saved trade's symbol lives on TradingView. Accepts what the trade
 * log may hold: "M&M", "bajaj-auto", "SBIN.NS", "RELIANCE.BO", "NSE:TCS", and
 * for the US "AAPL", "BRK-B" or "NASDAQ:AAPL" (no exchange = bare ticker).
 */
export function stockChartTarget(market: "IN" | "US", symbol: string): ChartTarget {
  const text = symbol.trim().toUpperCase().replace(/\s+/g, "");
  const colon = text.indexOf(":");
  if (colon > 0) return { exchange: text.slice(0, colon), ticker: text.slice(colon + 1) };
  if (market === "IN") {
    if (text.endsWith(".NS")) return { exchange: "NSE", ticker: text.slice(0, -3) };
    if (text.endsWith(".BO")) return { exchange: "BSE", ticker: text.slice(0, -3) };
    return { exchange: "NSE", ticker: text };
  }
  return { exchange: "", ticker: text };
}

/**
 * Which market's site chart (our own Yahoo-drawn chart) can stand in when
 * TradingView's embed says "Invalid symbol"; null for anything else
 * (crypto, forex, indices...).
 */
export function siteChartFor(t: ChartTarget): { market: "IN" | "US"; symbol: string } | null {
  if (isIndian(t)) return /^[A-Z0-9&\-_]+$/.test(t.ticker) ? { market: "IN", symbol: t.ticker.replace(/_/g, "-") } : null;
  if (isUsExchange(t.exchange)) return { market: "US", symbol: t.ticker.replace(/\./g, "-") };
  return null;
}

/** The other Indian exchange for the same company, if any. */
export function alternateExchange(t: ChartTarget): ChartTarget | null {
  if (t.exchange === "NSE") return { exchange: "BSE", ticker: t.ticker };
  if (t.exchange === "BSE") return { exchange: "NSE", ticker: t.ticker };
  return null;
}

export type LayoutLinkProblem = "snapshot" | "idea" | "not_chart";

/**
 * Reads what Praveen pastes from TradingView. Works for a chart layout link
 * from any TradingView site (www., in., no https://, with ?symbol= or
 * #hash after it) or the bare id ("AbCd1234"). Two look-alike links are NOT
 * layouts and are named so Settings can say what to copy instead:
 *  - tradingview.com/x/AbCd1234/ is a picture (snapshot) of a chart;
 *  - tradingview.com/chart/SBIN/AbCd1234-My-idea/ is a published idea
 *    (its first part is the stock, which used to be saved as the "id").
 */
export function readLayoutLink(raw: string | null | undefined): { id: string } | { problem: LayoutLinkProblem } | null {
  const text = (raw ?? "").trim();
  if (!text) return null;
  if (/tradingview\.com\/x\//i.test(text)) return { problem: "snapshot" };
  if (/tradingview\.com\/chart\/[^/?#]+\/[A-Za-z0-9]+-/i.test(text)) return { problem: "idea" };
  const fromLink = text.match(/tradingview\.com\/chart\/([A-Za-z0-9]+)\/?(?:[?#].*)?$/i);
  if (fromLink) return /^[A-Za-z0-9]{6,16}$/.test(fromLink[1]) ? { id: fromLink[1] } : { problem: "not_chart" };
  if (/tradingview\.com/i.test(text)) return { problem: "not_chart" };
  return /^[A-Za-z0-9]{6,16}$/.test(text) ? { id: text } : { problem: "not_chart" };
}

/** The layout id in a pasted link or bare id; null if it isn't one. */
export function parseLayoutId(raw: string | null | undefined): string | null {
  const r = readLayoutLink(raw);
  return r && "id" in r ? r.id : null;
}

/** The layout's own link, without a stock: what Settings shows and copies. */
export function layoutUrl(id: string): string {
  return `https://www.tradingview.com/chart/${id}/`;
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
