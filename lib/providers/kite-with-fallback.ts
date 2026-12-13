/**
 * India stock data: Zerodha Kite first, free delayed Yahoo second.
 *
 * Kite needs a fresh daily login (its access token dies every morning).
 * When nobody has reconnected - or Kite fails for any other reason - the
 * plain Kite provider returns nothing, and every India price on the site
 * went blank (Dec 2026: the stored token had expired on Nov 26, so no
 * Indian stock showed a live price for weeks). This wrapper keeps Kite as
 * the first choice but asks Yahoo for whatever Kite didn't return, so a
 * missed Zerodha login means "delayed price" instead of "no price".
 *
 * Symbols stay in Kite's format everywhere else (resolveProviderSymbol
 * still sees name "kite"), and are only turned into Yahoo's NSE format
 * ("SBIN" -> "SBIN.NS") here. Exchange-prefixed sector indices
 * ("NSE:BANKNIFTY") have no reliable Yahoo ticker, so they are never
 * sent to Yahoo.
 */

import type { DailyBar, MarketDataProvider, ProviderQuote, WeeklyBar } from "./types";

/** Kite NSE tradingsymbol -> Yahoo ticker, or null when Yahoo has no safe equivalent. */
export function kiteToYahooSymbol(symbol: string): string | null {
  const s = symbol.trim();
  // ":" = exchange-prefixed sector index, "^" = Yahoo index, "_"/" " = Kite index names (e.g. NIFTY_TOTAL_MKT) - no NSE stock uses these.
  if (!s || s.includes(":") || s.startsWith("^") || s.includes("_") || s.includes(" ")) return null;
  if (s.endsWith(".NS") || s.endsWith(".BO")) return s;
  return `${s}.NS`;
}

export class KiteWithYahooFallbackProvider implements MarketDataProvider {
  readonly name = "kite";

  constructor(
    private readonly primary: MarketDataProvider,
    private readonly fallback: MarketDataProvider,
  ) {}

  async getQuotes(symbols: string[]): Promise<Map<string, ProviderQuote>> {
    const result = await this.primary.getQuotes(symbols).catch(() => new Map<string, ProviderQuote>());

    const missing = new Map<string, string>(); // yahoo -> kite
    for (const symbol of symbols) {
      if (result.has(symbol)) continue;
      const yahooSymbol = kiteToYahooSymbol(symbol);
      if (yahooSymbol) missing.set(yahooSymbol, symbol);
    }
    if (missing.size === 0) return result;

    const fromYahoo = await this.fallback
      .getQuotes(Array.from(missing.keys()))
      .catch(() => new Map<string, ProviderQuote>());
    for (const [yahooSymbol, kiteSymbol] of missing) {
      const q = fromYahoo.get(yahooSymbol);
      if (q) result.set(kiteSymbol, { ...q, symbol: kiteSymbol, delayed: true });
    }
    return result;
  }

  async getWeeklyHistory(symbol: string, weeks: number): Promise<WeeklyBar[]> {
    const bars = await this.primary.getWeeklyHistory(symbol, weeks).catch(() => []);
    if (bars.length > 0) return bars;
    const yahooSymbol = kiteToYahooSymbol(symbol);
    return yahooSymbol ? this.fallback.getWeeklyHistory(yahooSymbol, weeks).catch(() => []) : [];
  }

  async getDailyHistory(symbol: string, fromDate: string, toDate: string): Promise<DailyBar[]> {
    const bars = await this.primary.getDailyHistory(symbol, fromDate, toDate).catch(() => []);
    if (bars.length > 0) return bars;
    const yahooSymbol = kiteToYahooSymbol(symbol);
    return yahooSymbol ? this.fallback.getDailyHistory(yahooSymbol, fromDate, toDate).catch(() => []) : [];
  }
}
