import { describe, expect, it } from "vitest";
import { appSectorsForStock, compassQuadrant, groupStocksBySector } from "./sector-compass";
import { INDIA_SECTOR_NAMES } from "./sector-map-seed";

const IN = new Set(INDIA_SECTOR_NAMES);
const US = new Set(["Technology", "Financials", "Health Care", "Real Estate", "Industrials"]);

describe("compassQuadrant", () => {
  it("uses the 1-week RS change when there is one", () => {
    expect(compassQuadrant(5, 1.2, false)).toBe("leading");
    expect(compassQuadrant(5, -0.4, true)).toBe("weakening");
    expect(compassQuadrant(-3, 0.8, false)).toBe("improving");
    expect(compassQuadrant(-3, -0.8, true)).toBe("lagging");
  });
  it("falls back to the board's RS-rising flag on the first week", () => {
    expect(compassQuadrant(5, null, true)).toBe("leading");
    expect(compassQuadrant(-2, null, true)).toBe("improving");
    expect(compassQuadrant(2, 0, false)).toBe("weakening");
  });
  it("is null without RS, and splits on RS sign without any momentum", () => {
    expect(compassQuadrant(null, 1, true)).toBeNull();
    expect(compassQuadrant(1, null, null)).toBe("leading");
    expect(compassQuadrant(-1, null, null)).toBe("lagging");
  });
});

describe("appSectorsForStock", () => {
  it("translates TradingView's Title Case sector names for India", () => {
    expect(appSectorsForStock("IN", "Process Industries", "Chemicals: Major Diversified", "PRIVISCL", IN)).toEqual(["Chemicals"]);
    expect(appSectorsForStock("IN", "Health Technology", "Biotechnology", "ANTHEM", IN)).toEqual(["Pharma"]);
    expect(appSectorsForStock("IN", "Technology Services", "Information Technology Services", "TCS", IN)).toEqual(["IT"]);
    expect(appSectorsForStock("IN", "Non-Energy Minerals", "Steel", "TATASTEEL", IN)).toEqual(["Metal"]);
  });
  it("sends defence and auto-parts makers to Defence and Auto", () => {
    expect(appSectorsForStock("IN", "Electronic Technology", "Aerospace & Defense", "HAL", IN)).toEqual(["Defence"]);
    expect(appSectorsForStock("IN", "Producer Manufacturing", "Auto Parts: OEM", "BOSCHLTD", IN)).toEqual(["Auto"]);
  });
  it("puts PSU banks under PSU Bank by ticker, private banks under Private Bank", () => {
    expect(appSectorsForStock("IN", "Finance", "Regional Banks", "SBIN", IN)).toEqual(["PSU Bank", "Bank"]);
    expect(appSectorsForStock("IN", "Finance", "Major Banks", "HDFCBANK", IN)).toEqual(["Private Bank", "Bank"]);
  });
  it("keeps a sector that is already a board name", () => {
    expect(appSectorsForStock("IN", "PSU Bank", "Regional Banks", "SBIN", IN)).toEqual(["PSU Bank"]);
  });
  it("maps US stocks to the SPDR sectors", () => {
    expect(appSectorsForStock("US", "Electronic Technology", "Semiconductors", "NVDA", US)).toEqual(["Technology"]);
    expect(appSectorsForStock("US", "Finance", "Real Estate Investment Trusts", "O", US)).toEqual(["Real Estate"]);
  });
  it("returns nothing for a blank or unknown sector", () => {
    expect(appSectorsForStock("IN", null, null, "X", IN)).toEqual([]);
    expect(appSectorsForStock("IN", "Something Else", null, "X", IN)).toEqual([]);
  });
});

describe("groupStocksBySector", () => {
  it("keeps each stock's newest alert, merges the watchlist, sorts by RS", () => {
    const grouped = groupStocksBySector(
      "IN",
      [
        { ticker: "ANTHEM", exchange: "NSE", sector: "Health Technology", industry: "Biotechnology", mrs: 10, grade: "B", signal_type: "breakout", week_ending: "2026-12-04", created_at: "2026-12-04T10:00:00Z" },
        { ticker: "ANTHEM", exchange: "NSE", sector: "Health Technology", industry: "Biotechnology", mrs: 23.8, grade: "A", signal_type: "pullback", week_ending: "2026-12-11", created_at: "2026-12-11T10:00:00Z" },
        { ticker: "SUNPHARMA", exchange: "NSE", sector: "Health Technology", industry: "Pharmaceuticals: Major", mrs: 4, grade: "A", signal_type: "breakout", week_ending: "2026-12-11", created_at: "2026-12-11T10:00:00Z" },
      ],
      [
        { ticker: "SUNPHARMA", exchange: "NSE", sector: null, industry: null },
        { ticker: "TCS", exchange: "NSE", sector: "Technology Services", industry: "Information Technology Services" },
      ],
      IN,
    );
    const pharma = grouped.get("Pharma")!;
    expect(pharma.map((s) => s.ticker)).toEqual(["ANTHEM", "SUNPHARMA"]);
    expect(pharma[0]).toMatchObject({ mrs: 23.8, grade: "A", signal: "pullback", onWatchlist: false });
    expect(pharma[1].onWatchlist).toBe(true);
    expect(grouped.get("IT")![0]).toMatchObject({ ticker: "TCS", fromScanner: false, onWatchlist: true, mrs: null });
  });
});
