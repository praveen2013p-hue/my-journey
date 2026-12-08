import { beforeEach, describe, expect, it } from "vitest";
import { __resetStoreForTests } from "./local-store";
import { addToWatchlist, listWatchlist, listWatchlistKeys, removeFromWatchlist } from "./watchlist";

beforeEach(async () => {
  await __resetStoreForTests();
});

describe("watchlist", () => {
  it("adds a ticker, then updates its metadata in place on a second add rather than duplicating", async () => {
    await addToWatchlist("u1", { market: "IN", ticker: "TCS", exchange: "NSE", sector: null, industry: null });
    await addToWatchlist("u1", { market: "IN", ticker: "TCS", exchange: "NSE", sector: "IT", industry: "Software" });

    const rows = await listWatchlist("u1");
    expect(rows).toHaveLength(1);
    expect(rows[0].sector).toBe("IT");
  });

  it("keeps watchlists separate per user", async () => {
    await addToWatchlist("u1", { market: "IN", ticker: "TCS", exchange: "NSE", sector: null, industry: null });
    await addToWatchlist("u2", { market: "US", ticker: "AAPL", exchange: "NASDAQ", sector: null, industry: null });

    expect(await listWatchlist("u1")).toHaveLength(1);
    expect(await listWatchlist("u2")).toHaveLength(1);
  });

  it("listWatchlistKeys returns \"market:ticker\" keys for quick row lookups", async () => {
    await addToWatchlist("u1", { market: "IN", ticker: "TCS", exchange: "NSE", sector: null, industry: null });
    const keys = await listWatchlistKeys("u1");
    expect(keys.has("IN:TCS")).toBe(true);
    expect(keys.has("US:TCS")).toBe(false);
  });

  it("removeFromWatchlist removes only the matching (user, market, ticker)", async () => {
    await addToWatchlist("u1", { market: "IN", ticker: "TCS", exchange: "NSE", sector: null, industry: null });
    await addToWatchlist("u1", { market: "US", ticker: "TCS", exchange: "NASDAQ", sector: null, industry: null });

    await removeFromWatchlist("u1", "IN", "TCS");

    const rows = await listWatchlist("u1");
    expect(rows).toHaveLength(1);
    expect(rows[0].market).toBe("US");
  });
});
