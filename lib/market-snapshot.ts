/**
 * Dashboard's "Market snapshot" widget (replaces the old Open trades/P&L
 * widget there - that data already lives on the Performance/Weekly Review
 * pages). Shows broad index levels, not individual stocks: Nifty 50,
 * Sensex, Nifty Midcap 100, Nifty Smallcap 100 for India; S&P 500,
 * Nasdaq, Dow Jones for US.
 *
 * India tries Kite first (if connected), then falls back to Yahoo for
 * Nifty 50 and Sensex specifically - direct ask: "Nifty 50 + sensex via
 * yahoo", since those two have fixed, reliable Yahoo tickers (^NSEI,
 * ^BSESN). Midcap 100/Smallcap 100 have no reliable Yahoo ticker, so they
 * still show "unavailable" without Kite rather than guessing - the same
 * honesty principle as before (lib/providers/index.ts), just no longer
 * all-or-nothing across all four. `kite.getIndexQuotes` already returns
 * an empty map with no session, so this needs no connection check of its
 * own. US goes through `getProviderForMarket` (not the Yahoo singleton
 * directly) so `FORCE_MOCK_US` keeps working the same way it does
 * everywhere else in the app, for tests and offline demos.
 */

import type { Market } from "./db/schema-types";
import { getIndiaIndexFallbackProvider, getProviderForMarket, kite } from "./providers";
import { createTtlCache } from "./ttl-cache";

export interface MarketSnapshotItem {
  label: string;
  value: number | null;
  changePct: number | null;
  unavailable: boolean;
}

const INDIA_INDICES: Array<{ label: string; exchange: "NSE" | "BSE"; symbol: string; yahooSymbol: string | null }> = [
  { label: "Nifty 50", exchange: "NSE", symbol: "NIFTY 50", yahooSymbol: "^NSEI" },
  { label: "Sensex", exchange: "BSE", symbol: "SENSEX", yahooSymbol: "^BSESN" },
  { label: "Nifty Midcap 100", exchange: "NSE", symbol: "NIFTY MIDCAP 100", yahooSymbol: null },
  { label: "Nifty Smallcap 100", exchange: "NSE", symbol: "NIFTY SMLCAP 100", yahooSymbol: null },
];

const US_INDICES: Array<{ label: string; symbol: string }> = [
  { label: "S&P 500", symbol: "^GSPC" },
  { label: "Nasdaq", symbol: "^IXIC" },
  { label: "Dow Jones", symbol: "^DJI" },
];

function changePct(price: number, previousClose: number | null): number | null {
  if (previousClose === null || previousClose === 0) return null;
  return ((price - previousClose) / previousClose) * 100;
}

async function getIndiaSnapshot(): Promise<MarketSnapshotItem[]> {
  const kiteQuotes = await kite.getIndexQuotes(INDIA_INDICES.map((i) => ({ exchange: i.exchange, symbol: i.symbol })));

  const missingWithYahoo = INDIA_INDICES.filter((i) => !kiteQuotes.get(`${i.exchange}:${i.symbol}`) && i.yahooSymbol);
  const yahooQuotes =
    missingWithYahoo.length > 0
      ? await getIndiaIndexFallbackProvider().getQuotes(missingWithYahoo.map((i) => i.yahooSymbol!))
      : new Map();

  return INDIA_INDICES.map((i) => {
    const kiteQ = kiteQuotes.get(`${i.exchange}:${i.symbol}`);
    const q = kiteQ ?? (i.yahooSymbol ? yahooQuotes.get(i.yahooSymbol) : undefined);
    return {
      label: i.label,
      value: q?.price ?? null,
      changePct: q ? changePct(q.price, q.previousClose) : null,
      unavailable: !q,
    };
  });
}

async function getUsSnapshot(): Promise<MarketSnapshotItem[]> {
  const provider = getProviderForMarket("US");
  const quotes = await provider.getQuotes(US_INDICES.map((i) => i.symbol));
  return US_INDICES.map((i) => {
    const q = quotes.get(i.symbol);
    return {
      label: i.label,
      value: q?.price ?? null,
      changePct: q ? changePct(q.price, q.previousClose) : null,
      unavailable: !q,
    };
  });
}

// Every (app) page's Sidebar can trigger a Dashboard pre-render in the
// background (DECISIONS.md), and this is a live Kite/Yahoo quote call -
// too slow/network-dependent to repeat on every single one of those. A
// couple of minutes old is still a fine "snapshot" at this app's
// swing-trading cadence.
const SNAPSHOT_CACHE_TTL_MS = 2 * 60 * 1000;
const cache = createTtlCache<Market, MarketSnapshotItem[]>(SNAPSHOT_CACHE_TTL_MS);

export async function getMarketSnapshot(market: Market): Promise<MarketSnapshotItem[]> {
  return cache.getOrCompute(market, () => (market === "IN" ? getIndiaSnapshot() : getUsSnapshot()));
}

export function __clearMarketSnapshotCacheForTests(): void {
  cache.clear();
}
