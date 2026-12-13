import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { __clearMarketSnapshotCacheForTests, getMarketSnapshot } from "./market-snapshot";

describe("getMarketSnapshot", () => {
  beforeEach(() => {
    __clearMarketSnapshotCacheForTests();
  });

  describe("India (forced to the mock provider)", () => {
    beforeEach(() => {
      process.env.FORCE_MOCK_IN = "true";
    });
    afterEach(() => {
      delete process.env.FORCE_MOCK_IN;
    });

    it("shows Nifty 50, Sensex and Nifty Bank from Yahoo-style index tickers", async () => {
      const snapshot = await getMarketSnapshot("IN");
      expect(snapshot.map((i) => i.label)).toEqual(["Nifty 50", "Sensex", "Nifty Bank"]);
      for (const item of snapshot) {
        expect(item.unavailable).toBe(false);
        expect(item.value).not.toBeNull();
      }
    });
  });

  describe("US (forced to the mock provider)", () => {
    beforeEach(() => {
      process.env.FORCE_MOCK_US = "true";
    });
    afterEach(() => {
      delete process.env.FORCE_MOCK_US;
    });

    it("returns S&P 500, Nasdaq and Dow Jones with a value and change%, never unavailable", async () => {
      const snapshot = await getMarketSnapshot("US");
      expect(snapshot.map((i) => i.label)).toEqual(["S&P 500", "Nasdaq", "Dow Jones"]);
      for (const item of snapshot) {
        expect(item.unavailable).toBe(false);
        expect(item.value).not.toBeNull();
        expect(item.changePct).not.toBeNull();
      }
    });
  });
});
