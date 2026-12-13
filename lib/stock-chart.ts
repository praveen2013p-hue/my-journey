/**
 * In-site stock chart (Dec 2026 ask: "whichever stock I save, when I click
 * the stock name its chart opens there in my website only"). TradingView's
 * free embed refuses NSE, so the Indian / US Market Business pages draw
 * their own chart from Yahoo history. Pure helpers here (no React, no
 * network) so the API route, the pop-up and tests share them.
 */

export type ChartRange = "1D" | "1W" | "1M" | "3M" | "6M" | "1Y" | "5Y";

export const CHART_RANGES: Array<{ value: ChartRange; label: string }> = [
  { value: "1D", label: "1D" },
  { value: "1W", label: "1W" },
  { value: "1M", label: "1M" },
  { value: "3M", label: "3M" },
  { value: "6M", label: "6M" },
  { value: "1Y", label: "1Y" },
  { value: "5Y", label: "5Y" },
];

export type BarInterval = "5m" | "30m" | "1d" | "1wk";

/** Days of history to ask for, and the bar size, per range. 1D asks for 5 days so a weekend/holiday still shows the last session. */
export const RANGE_CONFIG: Record<ChartRange, { days: number; interval: BarInterval; intraday: boolean }> = {
  "1D": { days: 5, interval: "5m", intraday: true },
  "1W": { days: 8, interval: "30m", intraday: true },
  "1M": { days: 31, interval: "1d", intraday: false },
  "3M": { days: 92, interval: "1d", intraday: false },
  "6M": { days: 183, interval: "1d", intraday: false },
  "1Y": { days: 366, interval: "1d", intraday: false },
  "5Y": { days: 5 * 366, interval: "1wk", intraday: false },
};

export function isChartRange(v: unknown): v is ChartRange {
  return typeof v === "string" && v in RANGE_CONFIG;
}

export interface Candle {
  /** Bar start, unix seconds (UTC). */
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  /** Null when Yahoo has no volume for the bar - never a guess. */
  v: number | null;
}

export interface StockChartResponse {
  symbol: string;
  providerSymbol: string | null;
  range: ChartRange;
  interval: BarInterval;
  candles: Candle[];
  quote: { price: number; previousClose: number | null; asOf: string; delayed: boolean } | null;
  /** Unix seconds when the server fetched this history (cached up to a few minutes). */
  fetchedAt: number;
}

export const MARKET_TZ: Record<"IN" | "US", string> = {
  IN: "Asia/Kolkata",
  US: "America/New_York",
};

/** yyyy-mm-dd of a unix-seconds time, in the market's own time zone. */
export function marketDate(t: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t * 1000));
}

/** Seconds to add so lightweight-charts (which shows UTC) prints the market's local clock. */
export function tzOffsetSeconds(t: number, timeZone: string): number {
  const d = new Date(t * 1000);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(d);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - d.getTime()) / 1000);
}

export interface ChartTrade {
  date: string; // yyyy-mm-dd
  side: "buy" | "sell";
  qty: number;
  price: number;
}

/**
 * Which bar a logged trade belongs on. Trades carry a date only, so: the
 * first bar of that day (intraday), that day's bar (daily), or the week bar
 * that contains it (weekly). Trades before the first bar or after the last
 * day are left off rather than pinned to the wrong candle.
 */
export function barForTrade(candles: Candle[], tradeDate: string, timeZone: string): number | null {
  if (candles.length === 0) return null;
  const dates = candles.map((c) => marketDate(c.t, timeZone));
  if (tradeDate < dates[0]) return null;
  const exact = dates.indexOf(tradeDate);
  if (exact >= 0) return candles[exact].t;
  // Weekly bars: the last bar that starts on or before the trade date, if the trade is within 7 days of it.
  let idx = -1;
  for (let i = 0; i < dates.length; i++) if (dates[i] <= tradeDate) idx = i;
  if (idx < 0) return null;
  const gapDays = (Date.parse(`${tradeDate}T00:00:00Z`) - Date.parse(`${dates[idx]}T00:00:00Z`)) / 86_400_000;
  const step = candles.length > 1 ? candles[1].t - candles[0].t : 0;
  const weekly = step >= 5 * 86_400;
  return weekly && gapDays < 7 ? candles[idx].t : null;
}

/** Synthetic, deterministic OHLC for the mock provider (tests / offline demo). Never shown for real stocks. */
export function mockCandles(symbol: string, range: ChartRange, nowSec: number): Candle[] {
  const cfg = RANGE_CONFIG[range];
  let hash = 0;
  for (let i = 0; i < symbol.length; i++) hash = (hash * 31 + symbol.charCodeAt(i)) >>> 0;
  const step = cfg.interval === "5m" ? 300 : cfg.interval === "30m" ? 1800 : cfg.interval === "1d" ? 86_400 : 7 * 86_400;
  const start = nowSec - cfg.days * 86_400;
  const out: Candle[] = [];
  let price = 50 + (hash % 4000);
  for (let t = Math.floor(start / step) * step, i = 0; t <= nowSec; t += step, i++) {
    const day = new Date(t * 1000).getUTCDay();
    if (cfg.interval !== "1wk" && (day === 0 || day === 6)) continue;
    if (cfg.intraday) {
      const hourUtc = new Date(t * 1000).getUTCHours() + new Date(t * 1000).getUTCMinutes() / 60;
      if (hourUtc < 3.75 || hourUtc >= 10) continue; // ~09:15-15:30 IST
    }
    const o = price;
    const move = Math.sin((hash % 97) + i * 0.37) * 0.012 + 0.0008;
    const c = Math.max(1, o * (1 + move));
    const h = Math.max(o, c) * (1 + Math.abs(Math.sin(i * 1.3)) * 0.006);
    const l = Math.min(o, c) * (1 - Math.abs(Math.cos(i * 1.7)) * 0.006);
    out.push({ t, o: r2(o), h: r2(h), l: r2(l), c: r2(c), v: Math.round(200_000 + Math.abs(Math.sin((hash % 53) + i * 0.7)) * 1_800_000) });
    price = c;
  }
  return out;
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Average buy price of the shares still held (FIFO), or null when none are held. */
export function heldAverage(trades: ChartTrade[]): { qty: number; avg: number } | null {
  const lots: Array<{ qty: number; price: number }> = [];
  const sorted = [...trades].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.side === "buy" ? -1 : 1));
  for (const t of sorted) {
    if (t.side === "buy") lots.push({ qty: t.qty, price: t.price });
    else {
      let left = t.qty;
      while (left > 1e-9 && lots.length) {
        const take = Math.min(left, lots[0].qty);
        lots[0].qty -= take;
        left -= take;
        if (lots[0].qty <= 1e-9) lots.shift();
      }
    }
  }
  const qty = lots.reduce((s, l) => s + l.qty, 0);
  if (qty <= 1e-9) return null;
  return { qty, avg: lots.reduce((s, l) => s + l.qty * l.price, 0) / qty };
}
