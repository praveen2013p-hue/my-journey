import type { Market, SymbolMapRow } from "../db/schema-types";
import { MockMarketDataProvider } from "./mock";
import type { MarketDataProvider } from "./types";
import { YahooMarketDataProvider } from "./yahoo";

const mock = new MockMarketDataProvider();
const yahoo = new YahooMarketDataProvider();

/**
 * India stocks always use free, delayed Yahoo quotes (SYMBOL.NS). Praveen
 * decided on 2026-12-13 he does not want a Zerodha connection: before this,
 * having KITE_API_KEY set sent India quotes to Kite only, and once the
 * daily Kite login lapsed (26 Nov 2026) every India price went blank.
 * KITE_API_KEY is no longer read anywhere.
 *
 * US uses the real Yahoo provider by default since it's free; set
 * `FORCE_MOCK_US=true` to use the mock instead (e.g. for an offline demo,
 * or in tests - every test touching US quotes already does this).
 *
 * `FORCE_MOCK_IN=true` is the India equivalent, for the same reason -
 * tests that previously relied on "no KITE_API_KEY in tests" implicitly
 * falling back to mock now need to say so explicitly, since that
 * fallback is Yahoo (a real network call) instead.
 *
 * Index levels (Dashboard market snapshot) use Yahoo's fixed index
 * tickers via getIndiaIndexFallbackProvider below. The Kite provider and
 * Zerodha login were removed entirely in Dec 2026.
 */
export function getProviderForMarket(market: Market): MarketDataProvider {
  if (market === "IN") {
    if (process.env.FORCE_MOCK_IN === "true") return mock;
    return yahoo;
  }
  if (process.env.FORCE_MOCK_US === "true") return mock;
  return yahoo;
}

/**
 * Always Yahoo (direct ask: Nifty 50 + Sensex via Yahoo, free) for the
 * two India indices that have a fixed, reliable Yahoo ticker - never Kite,
 * which needs its own exchange:symbol format rather than Yahoo's
 * ^-prefixed index tickers. Respects `FORCE_MOCK_IN` so tests/offline
 * demos stay deterministic, same as every other India quote call site.
 */
export function getIndiaIndexFallbackProvider(): MarketDataProvider {
  return process.env.FORCE_MOCK_IN === "true" ? mock : yahoo;
}

/**
 * Picks the provider symbol matching whichever provider `getProviderForMarket`
 * will actually use for this market right now (Yahoo, or the mock in tests). Every quote-fetching call site
 * (Capital Tracker, Watchlist, Sector constituents)
 * should go through this instead of its own `market === "IN" ? kite_symbol
 * : yahoo_symbol` ternary, so switching providers for India never needs a
 * matching fix in five different files again.
 */
export function resolveProviderSymbol(market: Market, mapping: SymbolMapRow | undefined | null): string | null {
  if (mapping?.status !== "mapped") return null;
  const provider = getProviderForMarket(market);
  if (provider.name === "yahoo" && market === "IN") return toYahooIndiaSymbol(mapping.yahoo_symbol);
  return mapping.yahoo_symbol;
}

/**
 * Yahoo only knows NSE stocks with a ".NS" suffix ("SBIN.NS"). The first
 * 24 India rows in symbol_map were saved before the suffix was added
 * automatically, so they hold a bare "SBIN" / "COHANCE" - which Yahoo
 * doesn't find, so those stocks showed no price (seen 2026-12-13 for
 * Cohance). Add ".NS" to any bare India ticker; leave ".NS"/".BO" and
 * index tickers ("^NSEI") as they are.
 */
export function toYahooIndiaSymbol(symbol: string | null): string | null {
  const s = symbol?.trim();
  if (!s) return null;
  if (s.startsWith("^") || /\.(NS|BO)$/i.test(s)) return s;
  return `${s}.NS`;
}

