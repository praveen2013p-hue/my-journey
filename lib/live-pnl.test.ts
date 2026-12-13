import { describe, expect, it } from "vitest";
import { guessProviderSymbol, liveLot, summariseLive } from "./live-pnl";

const lot = { symbol: "SBIN", buyDate: "2026-12-01", buyPrice: 100, qty: 10 };

describe("liveLot", () => {
  it("works out value, P&L and today's change", () => {
    const l = liveLot(lot, { price: 110, previousClose: 105 }, "2026-12-13");
    expect(l).toMatchObject({ ltp: 110, invested: 1000, currentValue: 1100, pnl: 100, dayChange: 50 });
    expect(l.pnlPct).toBeCloseTo(10);
    expect(l.dayChangePct).toBeCloseTo(4.7619, 3);
  });
  it("counts a lot bought today from its buy price", () => {
    const l = liveLot({ ...lot, buyDate: "2026-12-13" }, { price: 102, previousClose: 90 }, "2026-12-13");
    expect(l.dayChange).toBe(20);
  });
  it("leaves numbers empty without a price", () => {
    const l = liveLot(lot, null, "2026-12-13");
    expect(l).toMatchObject({ ltp: null, invested: 1000, currentValue: null, pnl: null, dayChange: null });
  });
});

describe("summariseLive", () => {
  it("adds up priced lots and ignores unpriced ones for P&L", () => {
    const a = liveLot(lot, { price: 110, previousClose: 100 }, "2026-12-13");
    const b = liveLot({ ...lot, buyPrice: 200 }, null, "2026-12-13");
    const s = summariseLive([a, b]);
    expect(s).toMatchObject({ invested: 3000, pricedInvested: 1000, currentValue: 1100, pnl: 100, dayChange: 100, priced: 1, total: 2 });
    expect(s.pnlPct).toBeCloseTo(10);
    expect(s.dayChangePct).toBeCloseTo(10);
  });
  it("is empty when nothing is priced", () => {
    const s = summariseLive([liveLot(lot, null, "2026-12-13")]);
    expect(s.pnl).toBeNull();
    expect(s.currentValue).toBeNull();
  });
});

describe("guessProviderSymbol", () => {
  it("adds .NS for India and keeps US tickers", () => {
    expect(guessProviderSymbol("IN", "sbin")).toBe("SBIN.NS");
    expect(guessProviderSymbol("IN", "M&M")).toBe("M&M.NS");
    expect(guessProviderSymbol("IN", "SBIN.BO")).toBe("SBIN.BO");
    expect(guessProviderSymbol("US", "aapl")).toBe("AAPL");
    expect(guessProviderSymbol("US", "bad ticker")).toBeNull();
  });
});
