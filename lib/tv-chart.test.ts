import { describe, expect, it } from "vitest";
import { alternateExchange, chartSymbol, chartWidgetUrl, intervalsFor, parseChartQuery, parseLayoutId, readLayoutLink, siteChartFor, stockChartTarget, tradingViewChartUrl, widgetTarget } from "./tv-chart";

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

describe("TradingView names for saved stocks (in-site chart on every stock click)", () => {
  const embedSymbol = (t: { exchange: string; ticker: string }) =>
    JSON.parse(decodeURIComponent(new URL(chartWidgetUrl(t, { interval: "D", theme: "dark", timezone: "Asia/Kolkata" })).hash.slice(1))).symbol;

  it("maps Indian trade-log names to NSE (full chart) and BSE (in-site chart)", () => {
    const mm = stockChartTarget("IN", "M&M");
    expect(chartSymbol(mm)).toBe("NSE:M&M");
    expect(embedSymbol(mm)).toBe("BSE:M_M");
    const bajaj = stockChartTarget("IN", "bajaj-auto");
    expect(chartSymbol(bajaj)).toBe("NSE:BAJAJ_AUTO");
    expect(embedSymbol(bajaj)).toBe("BSE:BAJAJ_AUTO");
    expect(embedSymbol(stockChartTarget("IN", "SBIN.NS"))).toBe("BSE:SBIN");
    expect(stockChartTarget("IN", "RELIANCE.BO")).toEqual({ exchange: "BSE", ticker: "RELIANCE" });
    expect(stockChartTarget("IN", "nse:tcs")).toEqual({ exchange: "NSE", ticker: "TCS" });
  });
  it("sends US tickers bare, with TradingView's dot for class shares", () => {
    expect(chartSymbol(stockChartTarget("US", "aapl"))).toBe("AAPL");
    expect(embedSymbol(stockChartTarget("US", "BRK-B"))).toBe("BRK.B");
    expect(chartSymbol(stockChartTarget("US", "NASDAQ:MSFT"))).toBe("NASDAQ:MSFT");
    expect(tradingViewChartUrl(stockChartTarget("US", "AAPL"))).toBe("https://www.tradingview.com/chart/?symbol=AAPL");
  });
  it("knows which site chart can stand in when TradingView says Invalid symbol", () => {
    expect(siteChartFor({ exchange: "NSE", ticker: "BAJAJ_AUTO" })).toEqual({ market: "IN", symbol: "BAJAJ-AUTO" });
    expect(siteChartFor({ exchange: "NSE", ticker: "M&M" })).toEqual({ market: "IN", symbol: "M&M" });
    expect(siteChartFor({ exchange: "", ticker: "BRK.B" })).toEqual({ market: "US", symbol: "BRK-B" });
    expect(siteChartFor({ exchange: "BATS", ticker: "AMGN" })).toEqual({ market: "US", symbol: "AMGN" });
    expect(siteChartFor({ exchange: "BINANCE", ticker: "BTCUSDT" })).toBeNull();
  });
});
