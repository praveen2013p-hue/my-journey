import { describe, expect, it } from "vitest";
import {
  buildSectorConstituentsFromCsv,
  dedupeTradingViewStocks,
  parseTradingViewStockCsv,
} from "./tradingview-stock-import";

const HEADER = "Symbol,Description,Price,Sector,Analyst rating";

function csv(rows: string[]): string {
  return [HEADER, ...rows].join("\n");
}

describe("parseTradingViewStockCsv", () => {
  it("parses rows by header name, ignoring columns this app doesn't use", () => {
    const parsed = parseTradingViewStockCsv(csv(["RELIANCE,Reliance Industries Limited,1500,Energy minerals,Buy"]));
    expect(parsed).toEqual([{ symbol: "RELIANCE", description: "Reliance Industries Limited", sector: "Energy minerals" }]);
  });

  it("returns an empty array when the required columns are missing", () => {
    expect(parseTradingViewStockCsv("Foo,Bar\n1,2")).toEqual([]);
  });

  it("skips rows with no symbol or description", () => {
    const parsed = parseTradingViewStockCsv(csv([",Missing Symbol,1,Finance,Buy", "NOCO,,1,Finance,Buy"]));
    expect(parsed).toEqual([]);
  });
});

describe("dedupeTradingViewStocks", () => {
  it("drops exact-duplicate symbol rows", () => {
    const stocks = [
      { symbol: "RELIANCE", description: "Reliance Industries Limited", sector: "Energy minerals" },
      { symbol: "RELIANCE", description: "Reliance Industries Limited", sector: "Energy minerals" },
    ];
    expect(dedupeTradingViewStocks(stocks)).toHaveLength(1);
  });

  it("prefers the '&'-containing symbol over the '_'-escaped one for the same company", () => {
    const stocks = [
      { symbol: "M_M", description: "Mahindra & Mahindra Ltd.", sector: "Consumer durables" },
      { symbol: "M&M", description: "Mahindra & Mahindra Ltd.", sector: "Consumer durables" },
    ];
    const deduped = dedupeTradingViewStocks(stocks);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].symbol).toBe("M&M");
  });

  it("prefers the plain symbol over a '.'-suffixed variant for the same company", () => {
    const stocks = [
      { symbol: "NXST.RR", description: "Nexus Select Trust", sector: "Finance" },
      { symbol: "NXST", description: "Nexus Select Trust", sector: "Finance" },
    ];
    const deduped = dedupeTradingViewStocks(stocks);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].symbol).toBe("NXST");
  });
});

describe("buildSectorConstituentsFromCsv", () => {
  it("splits stocks across sectors and counts unmapped (blank-sector) rows", () => {
    const text = csv([
      "HDFCBANK,HDFC Bank Limited,1600,Finance,Buy",
      "SBIN,State Bank of India,800,Finance,Buy",
      "TATASTEEL,Tata Steel Limited,150,Process industries,Hold",
      "NOSECTOR,Some Unclassified Ltd.,10,,Hold",
    ]);
    const summary = buildSectorConstituentsFromCsv(text);
    expect(summary.totalStocksParsed).toBe(4);
    expect(summary.totalStocksDeduped).toBe(4);
    expect(summary.unmappedCount).toBe(1);
    expect(summary.bySector.get("Bank")).toEqual(["HDFCBANK", "SBIN"]);
    expect(summary.bySector.get("Private Bank")).toEqual(["HDFCBANK"]);
    expect(summary.bySector.get("PSU Bank")).toEqual(["SBIN"]);
    expect(summary.bySector.get("Metal")).toEqual(["TATASTEEL"]);
  });

  it("dedupes the M&M/M_M case end to end, keeping the '&' symbol", () => {
    const text = csv([
      "M_M,Mahindra & Mahindra Ltd.,1400,Producer manufacturing,Buy",
      "M&M,Mahindra & Mahindra Ltd.,1400,Producer manufacturing,Buy",
    ]);
    const summary = buildSectorConstituentsFromCsv(text);
    expect(summary.totalStocksDeduped).toBe(1);
    expect(summary.bySector.get("Manufacturing")).toEqual(["M&M"]);
  });
});
