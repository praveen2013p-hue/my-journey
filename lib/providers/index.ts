import type { Market, SymbolMapRow } from "../db/schema-types";
import { KiteMarketDataProvider } from "./kite";
import { KiteWithYahooFallbackProvider } from "./kite-with-fallback";
import { MockMarketDataProvider } from "./mock";
import type { MarketDataProvider } from "./types";
import { YahooMarketDataProvider } from "./yahoo";

const mock = new MockMarketDataProvider();
const yahoo = new YahooMarketDataProvider();
const kite = new KiteMarketDataProvider();
/** India stocks: Kite first, Yahoo (delayed) for anything Kite misses - e.g. the daily Zerodha login has expired. */
const kiteWithFallback = new KiteWithYahooFallbackProvider(kite, yahoo);

/**
 * India uses the real Kite provider once KITE_API_KEY/KITE_API_SECRET
 * are set (BRIEF.md §2/§10) - otherwise free, delayed Yahoo quotes
 * (direct ask: "I do not want to spend money for zerodha API, I can wait
 * for delay"), never fabricated mock numbers for individual stocks. Once
 * Kite is configured, India stocks go through KiteWithYahooFallbackProvider:
 * Kite first, and Yahoo's delayed price for anything Kite returns nothing
 * for (most often: today's daily Zerodha login hasn't been done). Before
 * Dec 2026 there was no such fallback, and an expired token left every
 * India price blank for weeks.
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
 * Index-level data (Dashboard market snapshot, sector board) still needs
 * Kite specifically - Yahoo has no reliable mapping for most of the 28
 * NSE sector indices this app tracks, and Nifty Midcap/Smallcap 100 have
 * no Yahoo ticker either - so those stay on Kite/unavailable, unaffected
 * by this function. Nifty 50 and Sensex are the exception
 * (getIndiaIndexFallbackProvider below) since Yahoo does have fixed,
 * reliable tickers for those two specifically (^NSEI, ^BSESN).
 */
export function getProviderForMarket(market: Market): MarketDataProvider {
  if (market === "IN") {
    if (process.env.FORCE_MOCK_IN === "true") return mock;
    return process.env.KITE_API_KEY ? kiteWithFallback : yahoo;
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
 * will actually use for this market right now - not hardcoded by market
 * name, since India can resolve to either Kite or Yahoo depending on
 * whether `KITE_API_KEY` is set. Every quote-fetching call site
 * (Capital Tracker, Breakouts/Pullbacks, Performance, Sector constituents)
 * should go through this instead of its own `market === "IN" ? kite_symbol
 * : yahoo_symbol` ternary, so switching providers for India never needs a
 * matching fix in five different files again.
 */
export function resolveProviderSymbol(market: Market, mapping: SymbolMapRow | undefined | null): string | null {
  if (mapping?.status !== "mapped") return null;
  const provider = getProviderForMarket(market);
  return provider.name === "kite" ? mapping.kite_symbol : mapping.yahoo_symbol;
}

/** The concrete Kite/Yahoo singletons, for callers that need provider-specific methods (e.g. Dashboard's market-snapshot indices) beyond the shared MarketDataProvider interface. */
export { kite, kiteWithFallback, yahoo };
