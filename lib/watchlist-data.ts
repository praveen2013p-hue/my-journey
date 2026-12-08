/**
 * Server-side data assembly for the Watchlist page/tab - resolves each
 * watched ticker's live-quote provider symbol the same way
 * breakouts-data.ts does for Breakouts/Pullbacks, batched per market.
 */

import { listWatchlist } from "./db/watchlist";
import { listSymbolMappingsForTickers } from "./db/symbol-map";
import type { Market, SymbolMapRow } from "./db/schema-types";
import { resolveProviderSymbol } from "./providers";

export interface WatchlistRow {
  market: Market;
  ticker: string;
  exchange: string;
  sector: string | null;
  industry: string | null;
  providerSymbol: string | null;
  addedAt: string;
}

export async function getWatchlistPageData(userId: string): Promise<WatchlistRow[]> {
  const items = await listWatchlist(userId);
  const marketsOnPage = Array.from(new Set(items.map((i) => i.market)));
  const symbolMappings = new Map<string, SymbolMapRow>();
  await Promise.all(
    marketsOnPage.map(async (m) => {
      const tickers = items.filter((i) => i.market === m).map((i) => i.ticker);
      const mapped = await listSymbolMappingsForTickers(m, tickers);
      for (const [ticker, row] of mapped) symbolMappings.set(`${m}:${ticker}`, row);
    }),
  );

  return items.map((i) => ({
    market: i.market,
    ticker: i.ticker,
    exchange: i.exchange,
    sector: i.sector,
    industry: i.industry,
    providerSymbol: resolveProviderSymbol(i.market, symbolMappings.get(`${i.market}:${i.ticker}`)),
    addedAt: i.added_at,
  }));
}
