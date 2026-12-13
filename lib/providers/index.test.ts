import { afterEach, describe, expect, it } from "vitest";
import { getProviderForMarket, kite, resolveProviderSymbol, toYahooIndiaSymbol, yahoo } from "./index";
import type { SymbolMapRow } from "../db/schema-types";

const ORIGINAL_KITE_KEY = process.env.KITE_API_KEY;
const ORIGINAL_FORCE_MOCK_IN = process.env.FORCE_MOCK_IN;

afterEach(() => {
  if (ORIGINAL_KITE_KEY === undefined) delete process.env.KITE_API_KEY;
  else process.env.KITE_API_KEY = ORIGINAL_KITE_KEY;
  if (ORIGINAL_FORCE_MOCK_IN === undefined) delete process.env.FORCE_MOCK_IN;
  else process.env.FORCE_MOCK_IN = ORIGINAL_FORCE_MOCK_IN;
});

function mapping(overrides: Partial<SymbolMapRow> = {}): SymbolMapRow {
  return {
    id: 1,
    market: "IN",
    tv_ticker: "SBIN",
    exchange: "NSE",
    kite_symbol: "SBIN",
    yahoo_symbol: "SBIN.NS",
    status: "mapped",
    notes: null,
    ...overrides,
  };
}

describe("getProviderForMarket", () => {
  it("uses Yahoo for India when KITE_API_KEY is unset (direct ask: don't require a paid Kite plan)", () => {
    delete process.env.KITE_API_KEY;
    expect(getProviderForMarket("IN")).toBe(yahoo);
  });

  it("still uses Yahoo for India when KITE_API_KEY is set (2026-12-13: no Zerodha connection wanted)", () => {
    process.env.KITE_API_KEY = "test-key";
    expect(getProviderForMarket("IN")).toBe(yahoo);
  });

  it("FORCE_MOCK_IN overrides Kite even when configured", () => {
    process.env.KITE_API_KEY = "test-key";
    process.env.FORCE_MOCK_IN = "true";
    expect(getProviderForMarket("IN")).not.toBe(kite);
    expect(getProviderForMarket("IN")).not.toBe(yahoo);
  });
});

describe("resolveProviderSymbol", () => {
  it("returns null for an unmapped ticker", () => {
    expect(resolveProviderSymbol("IN", mapping({ status: "unmapped" }))).toBeNull();
  });

  it("returns null when there's no mapping row at all", () => {
    expect(resolveProviderSymbol("IN", undefined)).toBeNull();
    expect(resolveProviderSymbol("IN", null)).toBeNull();
  });

  it("picks the Yahoo symbol for India when Kite isn't configured", () => {
    delete process.env.KITE_API_KEY;
    expect(resolveProviderSymbol("IN", mapping())).toBe("SBIN.NS");
  });

  it("still picks the Yahoo symbol for India when a Kite key is set", () => {
    process.env.KITE_API_KEY = "test-key";
    expect(resolveProviderSymbol("IN", mapping())).toBe("SBIN.NS");
  });

  it("adds the .NS suffix to old India rows saved without it (Cohance, 2026-12-13)", () => {
    delete process.env.KITE_API_KEY;
    expect(resolveProviderSymbol("IN", mapping({ tv_ticker: "COHANCE", kite_symbol: "COHANCE", yahoo_symbol: "COHANCE" }))).toBe(
      "COHANCE.NS",
    );
  });

  it("always picks the Yahoo symbol for US", () => {
    expect(
      resolveProviderSymbol(
        "US",
        mapping({ market: "US", tv_ticker: "AAPL", kite_symbol: null, yahoo_symbol: "AAPL" }),
      ),
    ).toBe("AAPL");
  });
});

describe("toYahooIndiaSymbol", () => {
  it("adds .NS only when missing", () => {
    expect(toYahooIndiaSymbol("SBIN")).toBe("SBIN.NS");
    expect(toYahooIndiaSymbol("SBIN.NS")).toBe("SBIN.NS");
    expect(toYahooIndiaSymbol("SBIN.BO")).toBe("SBIN.BO");
    expect(toYahooIndiaSymbol("^NSEI")).toBe("^NSEI");
    expect(toYahooIndiaSymbol(null)).toBeNull();
    expect(toYahooIndiaSymbol(" ")).toBeNull();
  });
});
