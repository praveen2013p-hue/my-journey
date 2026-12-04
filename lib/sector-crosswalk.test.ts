import { describe, expect, it } from "vitest";
import { mapTradingViewStockToAppSectors } from "./sector-crosswalk";
import { INDIA_SECTOR_NAMES } from "./sector-map-seed";

describe("mapTradingViewStockToAppSectors", () => {
  it("returns an empty array for a blank TradingView sector - never a guess", () => {
    expect(mapTradingViewStockToAppSectors("", "Some Company Ltd.")).toEqual([]);
  });

  it("splits a PSU bank into both Bank and PSU Bank", () => {
    expect(mapTradingViewStockToAppSectors("Finance", "State Bank of India")).toEqual(["PSU Bank", "Bank"]);
  });

  it("splits a private bank into both Bank and Private Bank", () => {
    expect(mapTradingViewStockToAppSectors("Finance", "HDFC Bank Limited")).toEqual(["Private Bank", "Bank"]);
  });

  it("routes housing finance companies to Housing, not generic Financial Svcs", () => {
    expect(mapTradingViewStockToAppSectors("Finance", "LIC Housing Finance Ltd.")).toEqual(["Housing"]);
  });

  it("routes stock exchanges/depositories to Capital Markets", () => {
    expect(mapTradingViewStockToAppSectors("Finance", "Central Depository Services Limited")).toEqual([
      "Capital Markets",
    ]);
  });

  it("falls back to Financial Svcs for an unrecognized Finance stock", () => {
    expect(mapTradingViewStockToAppSectors("Finance", "Generic Insurance Co Ltd.")).toEqual(["Financial Svcs"]);
  });

  it("routes steel/metal producers under Process industries to Metal", () => {
    expect(mapTradingViewStockToAppSectors("Process industries", "Tata Steel Limited")).toEqual(["Metal"]);
  });

  it("falls back to Commodities for an unrecognized Process industries stock", () => {
    expect(mapTradingViewStockToAppSectors("Process industries", "Some Paper Mills Ltd.")).toEqual(["Commodities"]);
  });

  it("routes auto makers under Producer manufacturing to Auto", () => {
    expect(mapTradingViewStockToAppSectors("Producer manufacturing", "Tata Motors Limited")).toEqual(["Auto"]);
  });

  it("applies the global Realty override regardless of TradingView sector", () => {
    expect(mapTradingViewStockToAppSectors("Finance", "DLF Realty Limited")).toEqual(["Realty"]);
    expect(mapTradingViewStockToAppSectors("Process industries", "Godrej Properties Limited")).toEqual(["Realty"]);
  });

  it("maps every simple-lookup TradingView sector to a sector this app actually has", () => {
    const simpleSectors = [
      "Non-energy minerals",
      "Technology services",
      "Consumer non-durables",
      "Health technology",
      "Industrial services",
      "Consumer durables",
      "Consumer services",
      "Distribution services",
      "Commercial services",
      "Electronic technology",
      "Transportation",
      "Retail trade",
      "Utilities",
      "Health services",
      "Energy minerals",
      "Communications",
      "Miscellaneous",
      "Government",
    ];
    for (const tvSector of simpleSectors) {
      const mapped = mapTradingViewStockToAppSectors(tvSector, "Unrecognizable Co Ltd.");
      expect(mapped).toHaveLength(1);
      expect(INDIA_SECTOR_NAMES).toContain(mapped[0]);
    }
  });
});
