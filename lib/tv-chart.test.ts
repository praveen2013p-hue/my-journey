import { describe, expect, it } from "vitest";
import { alternateExchange, chartWidgetUrl, parseChartQuery, tradingViewChartUrl } from "./tv-chart";

describe("parseChartQuery", () => {
  it("defaults a bare name to NSE", () => {
    expect(parseChartQuery(" sbin ")).toEqual({ exchange: "NSE", ticker: "SBIN" });
  });
  it("keeps an explicit exchange", () => {
    expect(parseChartQuery("nasdaq:aapl")).toEqual({ exchange: "NASDAQ", ticker: "AAPL" });
    expect(parseChartQuery("NSE:M&M")).toEqual({ exchange: "NSE", ticker: "M&M" });
  });
  it("understands Yahoo suffixes", () => {
    expect(parseChartQuery("RELIANCE.NS")).toEqual({ exchange: "NSE", ticker: "RELIANCE" });
    expect(parseChartQuery("500112.BO")).toEqual({ exchange: "BSE", ticker: "500112" });
  });
  it("refuses junk", () => {
    expect(parseChartQuery("")).toBeNull();
    expect(parseChartQuery("<script>")).toBeNull();
  });
});

describe("chart URLs", () => {
  it("swaps NSE and BSE only", () => {
    expect(alternateExchange({ exchange: "NSE", ticker: "TCS" })).toEqual({ exchange: "BSE", ticker: "TCS" });
    expect(alternateExchange({ exchange: "BATS", ticker: "AMGN" })).toBeNull();
  });
  it("builds the TradingView links", () => {
    expect(tradingViewChartUrl({ exchange: "NSE", ticker: "M&M" })).toBe("https://www.tradingview.com/chart/?symbol=NSE%3AM%26M");
    const w = new URL(chartWidgetUrl({ exchange: "NSE", ticker: "SBIN" }, { interval: "D", theme: "dark", timezone: "Asia/Kolkata" }));
    expect(w.host).toBe("s.tradingview.com");
    expect(w.searchParams.get("symbol")).toBe("NSE:SBIN");
    expect(w.searchParams.get("interval")).toBe("D");
  });
});
