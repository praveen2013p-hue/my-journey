/**
 * Dashboard's "Market snapshot" widget (replaces the old Open trades/P&L
 * widget there - that data already lives on the Performance/Weekly Review
 * pages). Shows broad index levels, not individual stocks: Nifty 50,
 * Sensex, Nifty Bank for India; S&P 500,
 * Nasdaq, Dow Jones for US.
 *
 * India uses Yahoo's fixed index tickers (^NSEI, ^BSESN, ^NSEBANK); the
 * Zerodha/Kite connection was removed in Dec 2026, and Midcap/Smallcap 100
 * went with it (no reliable Yahoo ticker, so they only ever showed
 * "unavailable"). Both markets go through the provider helpers (not the
 * Yahoo singleton directly) so FORCE_MOCK_IN / FORCE_MOCK_US keep working
 * for tests and offline demos.
 */

import type { Market } from "./db/schema-types";
import { getIndiaIndexFallbackProvider, getProviderForMarket } from "./providers";
import { createTtlCache } from "./ttl-cache";

export interface MarketSnapshotItem {
  label: string;
  value: number | null;
  changePct: number | null;
  unavailable: boolean;
}

const INDIA_INDICES: Array<{ label: string; symbol: string }> = [
  { label: "Nifty 50", symbol: "^NSEI" },
  { label: "Sensex", symbol: "^BSESN" },
  { label: "Nifty Bank", symbol: "^NSEBANK" },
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

function toItems(indices: Array<{ label: string; symbol: string }>, quotes: Map<string, { price: number; previousClose: number | null }>): MarketSnapshotItem[] {
  return indices.map((i) => {
    const q = quotes.get(i.symbol);
    return {
      label: i.label,
      value: q?.price ?? null,
      changePct: q ? changePct(q.price, q.previousClose) : null,
      unavailable: !q,
    };
  });
}

async function getIndiaSnapshot(): Promise<MarketSnapshotItem[]> {
  const quotes = await getIndiaIndexFallbackProvider().getQuotes(INDIA_INDICES.map((i) => i.symbol));
  return toItems(INDIA_INDICES, quotes);
}

async function getUsSnapshot(): Promise<MarketSnapshotItem[]> {
  const quotes = await getProviderForMarket("US").getQuotes(US_INDICES.map((i) => i.symbol));
  return toItems(US_INDICES, quotes);
}

// Every (app) page's Sidebar can trigger a Dashboard pre-render in the
// background (DECISIONS.md), and this is a live Yahoo quote call -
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
