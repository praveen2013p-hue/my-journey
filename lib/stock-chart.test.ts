import { describe, expect, it } from "vitest";
import { barForTrade, heldAverage, marketDate, mockCandles, tzOffsetSeconds, type Candle } from "./stock-chart";

const IST = "Asia/Kolkata";
const day = (iso: string, hhmmUtc = "03:45") => Math.floor(Date.parse(`${iso}T${hhmmUtc}:00Z`) / 1000);
const c = (t: number): Candle => ({ t, o: 1, h: 1, l: 1, c: 1, v: 1 });

describe("stock chart helpers", () => {
  it("reads dates and clock offsets in the market's time zone", () => {
    expect(marketDate(day("2026-12-11", "20:00"), IST)).toBe("2026-12-12"); // 01:30 IST next day
    expect(tzOffsetSeconds(day("2026-12-11"), IST)).toBe(19_800);
    expect(tzOffsetSeconds(day("2026-07-01", "15:00"), "America/New_York")).toBe(-14_400);
    expect(tzOffsetSeconds(day("2026-12-01", "15:00"), "America/New_York")).toBe(-18_000);
  });

  it("puts a trade on that day's bar, the week bar holding it, or nowhere", () => {
    const daily = [c(day("2026-12-08")), c(day("2026-12-09")), c(day("2026-12-10"))];
    expect(barForTrade(daily, "2026-12-09", IST)).toBe(daily[1].t);
    expect(barForTrade(daily, "2026-12-01", IST)).toBeNull(); // before the chart
    expect(barForTrade(daily, "2026-12-12", IST)).toBeNull(); // no bar for it
    const weekly = [c(day("2026-11-30")), c(day("2026-12-07"))];
    expect(barForTrade(weekly, "2026-12-03", IST)).toBe(weekly[0].t);
    const intraday = [c(day("2026-12-10", "03:45")), c(day("2026-12-10", "03:50"))];
    expect(barForTrade(intraday, "2026-12-10", IST)).toBe(intraday[0].t);
  });

  it("averages only the shares still held (FIFO)", () => {
    expect(
      heldAverage([
        { date: "2026-01-01", side: "buy", qty: 10, price: 100 },
        { date: "2026-02-01", side: "buy", qty: 10, price: 200 },
        { date: "2026-03-01", side: "sell", qty: 10, price: 250 },
      ]),
    ).toEqual({ qty: 10, avg: 200 });
    expect(heldAverage([{ date: "2026-01-01", side: "buy", qty: 5, price: 10 }, { date: "2026-01-02", side: "sell", qty: 5, price: 12 }])).toBeNull();
  });

  it("makes sane mock candles", () => {
    const now = day("2026-12-11", "08:00");
    const bars = mockCandles("SBIN.NS", "6M", now);
    expect(bars.length).toBeGreaterThan(100);
    for (const b of bars) expect(b.h).toBeGreaterThanOrEqual(Math.max(b.o, b.c));
    expect(mockCandles("SBIN.NS", "1D", now).length).toBeGreaterThan(0);
  });
});
