import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { __clearMarketSnapshotCacheForTests, getMarketSnapshot } from "./market-snapshot";

describe("getMarketSnapshot", () => {
  beforeEach(() => {
    __clearMarketSnapshotCacheForTests();
  });

  describe("India (no KITE_API_KEY in tests, so no Zerodha session)", () => {
    beforeEach(() => {
      process.env.FORCE_MOCK_IN = "true";
    });
    afterEach(() => {
      delete process.env.FORCE_MOCK_IN;
    });

    it("falls back to Yahoo for Nifty 50 and Sensex specifically, never substituting Midcap/Smallcap 100", async () => {
      const snapshot = await getMarketSnapshot("IN");
      expect(snapshot.map((i) => i.label)).toEqual(["Nifty 50", "Sensex", "Nifty Midcap 100", "Nifty Smallcap 100"]);

      const nifty = snapshot.find((i) => i.label === "Nifty 50")!;
      const sensex = snapshot.find((i) => i.label === "Sensex")!;
      expect(nifty.unavailable).toBe(false);
      expect(nifty.value).not.toBeNull();
      expect(sensex.unavailable).toBe(false);
      expect(sensex.value).not.toBeNull();

      const midcap = snapshot.find((i) => i.label === "Nifty Midcap 100")!;
      const smallcap = snapshot.find((i) => i.label === "Nifty Smallcap 100")!;
      expect(midcap.unavailable && midcap.value === null && midcap.changePct === null).toBe(true);
      expect(smallcap.unavailable && smallcap.value === null && smallcap.changePct === null).toBe(true);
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
