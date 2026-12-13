import { describe, expect, it } from "vitest";
import { alternateExchange, chartWidgetUrl, intervalsFor, parseChartQuery, parseLayoutId, readLayoutLink, stockChartTarget, tradingViewChartUrl, widgetTarget } from "./tv-chart";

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
    expect(tradingViewChartUrl({ exchange: "NSE", ticker: "SBIN" }, "AbCd1234")).toBe("https://www.tradingview.com/chart/AbCd1234/?symbol=NSE%3ASBIN");
    expect(tradingViewChartUrl({ exchange: "NSE", ticker: "SBIN" }, "../evil")).toBe("https://www.tradingview.com/chart/?symbol=NSE%3ASBIN");
  });
  it("builds the embed URL the way TradingView's own script does (settings in the hash)", () => {
    const w = new URL(chartWidgetUrl({ exchange: "NASDAQ", ticker: "AAPL" }, { interval: "60", theme: "dark", timezone: "Asia/Kolkata" }));
    expect(w.origin).toBe("https://www.tradingview-widget.com");
    expect(w.pathname).toBe("/embed-widget/advanced-chart/");
    expect(w.searchParams.get("locale")).toBe("en");
    const cfg = JSON.parse(decodeURIComponent(w.hash.slice(1)));
    expect(cfg.symbol).toBe("NASDAQ:AAPL");
    expect(cfg.interval).toBe("60");
    expect(cfg.hotlist).toBe(false);
  });
  it("shows Indian stocks from BSE, Day/Week/Month only (NSE is refused in embeds)", () => {
    expect(widgetTarget({ exchange: "NSE", ticker: "TCS" })).toEqual({ exchange: "BSE", ticker: "TCS" });
    expect(widgetTarget({ exchange: "NASDAQ", ticker: "AAPL" })).toEqual({ exchange: "NASDAQ", ticker: "AAPL" });
    const w = new URL(chartWidgetUrl({ exchange: "NSE", ticker: "SBIN" }, { interval: "15", theme: "light", timezone: "Asia/Kolkata" }));
    const cfg = JSON.parse(decodeURIComponent(w.hash.slice(1)));
    expect(cfg.symbol).toBe("BSE:SBIN");
    expect(cfg.interval).toBe("D");
    expect(intervalsFor({ exchange: "NSE", ticker: "SBIN" }).map((i) => i.value)).toEqual(["D", "W", "M"]);
    expect(intervalsFor({ exchange: "NYSE", ticker: "KO" })).toHaveLength(5);
  });
});

describe("parseLayoutId", () => {
  it("takes a pasted chart link or a bare id", () => {
    expect(parseLayoutId("https://in.tradingview.com/chart/AbCd1234/?symbol=NSE%3ASBIN")).toBe("AbCd1234");
    expect(parseLayoutId(" https://www.tradingview.com/chart/Xy9Zq8Wv/ ")).toBe("Xy9Zq8Wv");
    expect(parseLayoutId("AbCd1234")).toBe("AbCd1234");
    expect(parseLayoutId("tradingview.com/chart/GTZij2tg")).toBe("GTZij2tg");
    expect(parseLayoutId("https://www.tradingview.com/chart/GTZij2tg/#tv-chart")).toBe("GTZij2tg");
    expect(parseLayoutId("https://in.tradingview.com/chart/GTZij2tg/?symbol=NSE%3ASBIN&interval=D")).toBe("GTZij2tg");
  });
  it("names the look-alike links that are not layouts", () => {
    expect(readLayoutLink("https://www.tradingview.com/x/AbCd1234/")).toEqual({ problem: "snapshot" });
    expect(readLayoutLink("https://in.tradingview.com/chart/SBIN/lTSwg6ty-SBIN-breakout/")).toEqual({ problem: "idea" });
    expect(parseLayoutId("https://in.tradingview.com/chart/SBIN/lTSwg6ty-SBIN-breakout/")).toBeNull();
    expect(readLayoutLink("https://www.tradingview.com/symbols/NSE-SBIN/")).toEqual({ problem: "not_chart" });
    expect(readLayoutLink("")).toBeNull();
  });
  it("refuses anything else", () => {
    expect(parseLayoutId("")).toBeNull();
    expect(parseLayoutId("https://www.tradingview.com/chart/")).toBeNull();
    expect(parseLayoutId("javascript:alert(1)")).toBeNull();
    expect(parseLayoutId(null)).toBeNull();
  });
});

describe("stockChartTarget (stock name click -> my TradingView layout)", () => {
  const url = (m: "IN" | "US", s: string) => tradingViewChartUrl(stockChartTarget(m, s), "GTZij2tg");

  it("Indian symbols as saved in the trade log", () => {
    expect(url("IN", "M&M")).toBe("https://www.tradingview.com/chart/GTZij2tg/?symbol=NSE%3AM%26M");
    expect(url("IN", "BAJAJ-AUTO")).toBe("https://www.tradingview.com/chart/GTZij2tg/?symbol=NSE%3ABAJAJ_AUTO");
    expect(url("IN", " sbin.ns ")).toBe("https://www.tradingview.com/chart/GTZij2tg/?symbol=NSE%3ASBIN");
    expect(url("IN", "RELIANCE.BO")).toBe("https://www.tradingview.com/chart/GTZij2tg/?symbol=BSE%3ARELIANCE");
    expect(url("IN", "NSE:TCS")).toBe("https://www.tradingview.com/chart/GTZij2tg/?symbol=NSE%3ATCS");
    expect(url("IN", "COHANCE")).toBe("https://www.tradingview.com/chart/GTZij2tg/?symbol=NSE%3ACOHANCE");
  });

  it("US symbols go out bare unless an exchange is saved", () => {
    expect(url("US", "aapl")).toBe("https://www.tradingview.com/chart/GTZij2tg/?symbol=AAPL");
    expect(url("US", "BRK-B")).toBe("https://www.tradingview.com/chart/GTZij2tg/?symbol=BRK.B");
    expect(url("US", "NASDAQ:AMGN")).toBe("https://www.tradingview.com/chart/GTZij2tg/?symbol=NASDAQ%3AAMGN");
  });
});
