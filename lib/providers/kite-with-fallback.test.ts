import { describe, expect, it, vi } from "vitest";
import { KiteWithYahooFallbackProvider, kiteToYahooSymbol } from "./kite-with-fallback";
import type { MarketDataProvider, ProviderQuote } from "./types";

function quote(symbol: string, price: number, delayed = false): ProviderQuote {
  return { symbol, price, previousClose: price - 1, asOf: "2026-12-12T10:00:00.000Z", delayed };
}

function fake(overrides: Partial<MarketDataProvider>): MarketDataProvider {
  return {
    name: "fake",
    getQuotes: vi.fn(async () => new Map()),
    getWeeklyHistory: vi.fn(async () => []),
    getDailyHistory: vi.fn(async () => []),
    ...overrides,
  };
}

describe("kiteToYahooSymbol", () => {
  it("adds the NSE suffix to plain tickers", () => {
    expect(kiteToYahooSymbol("SBIN")).toBe("SBIN.NS");
    expect(kiteToYahooSymbol("BAJAJ-AUTO")).toBe("BAJAJ-AUTO.NS");
    expect(kiteToYahooSymbol("M&M")).toBe("M&M.NS");
  });
  it("never guesses for sector indices or Yahoo index tickers", () => {
    expect(kiteToYahooSymbol("NSE:BANKNIFTY")).toBeNull();
    expect(kiteToYahooSymbol("^NSEI")).toBeNull();
    expect(kiteToYahooSymbol("NIFTY_TOTAL_MKT")).toBeNull();
    expect(kiteToYahooSymbol("")).toBeNull();
  });
  it("leaves already-suffixed tickers alone", () => {
    expect(kiteToYahooSymbol("SBIN.NS")).toBe("SBIN.NS");
  });
});

describe("KiteWithYahooFallbackProvider", () => {
  it("uses Kite when it has a price and never calls Yahoo", async () => {
    const yahoo = fake({});
    const p = new KiteWithYahooFallbackProvider(
      fake({ getQuotes: async () => new Map([["SBIN", quote("SBIN", 800)]]) }),
      yahoo,
    );
    const out = await p.getQuotes(["SBIN"]);
    expect(out.get("SBIN")?.price).toBe(800);
    expect(out.get("SBIN")?.delayed).toBe(false);
    expect(yahoo.getQuotes).not.toHaveBeenCalled();
  });

  it("fills in from Yahoo when the Zerodha login has expired (Kite returns nothing)", async () => {
    const yahoo = fake({
      getQuotes: vi.fn(async () => new Map([["SBIN.NS", quote("SBIN.NS", 801, true)], ["TCS.NS", quote("TCS.NS", 3500, true)]])),
    });
    const p = new KiteWithYahooFallbackProvider(fake({}), yahoo);
    const out = await p.getQuotes(["SBIN", "TCS"]);
    expect(yahoo.getQuotes).toHaveBeenCalledWith(["SBIN.NS", "TCS.NS"]);
    expect(out.get("SBIN")).toMatchObject({ symbol: "SBIN", price: 801, delayed: true });
    expect(out.get("TCS")?.price).toBe(3500);
  });

  it("only asks Yahoo for the symbols Kite missed", async () => {
    const yahoo = fake({ getQuotes: vi.fn(async () => new Map([["TCS.NS", quote("TCS.NS", 3500, true)]])) });
    const p = new KiteWithYahooFallbackProvider(
      fake({ getQuotes: async () => new Map([["SBIN", quote("SBIN", 800)]]) }),
      yahoo,
    );
    const out = await p.getQuotes(["SBIN", "TCS"]);
    expect(yahoo.getQuotes).toHaveBeenCalledWith(["TCS.NS"]);
    expect(out.size).toBe(2);
  });

  it("survives Kite throwing", async () => {
    const yahoo = fake({ getQuotes: async () => new Map([["SBIN.NS", quote("SBIN.NS", 801, true)]]) });
    const p = new KiteWithYahooFallbackProvider(
      fake({ getQuotes: async () => { throw new Error("boom"); } }),
      yahoo,
    );
    expect((await p.getQuotes(["SBIN"])).get("SBIN")?.price).toBe(801);
  });

  it("falls back to Yahoo history when Kite has none", async () => {
    const yahoo = fake({ getDailyHistory: vi.fn(async () => [{ date: "2026-12-11", close: 10, volume: 1 }]) });
    const p = new KiteWithYahooFallbackProvider(fake({}), yahoo);
    expect(await p.getDailyHistory("SBIN", "2026-12-01", "2026-12-12")).toHaveLength(1);
    expect(yahoo.getDailyHistory).toHaveBeenCalledWith("SBIN.NS", "2026-12-01", "2026-12-12");
    expect(await p.getWeeklyHistory("NSE:BANKNIFTY", 10)).toEqual([]);
  });
});
