/**
 * Server side of the in-site stock chart: OHLC candles from Yahoo
 * (SYMBOL.NS for India - same free, ~15 min delayed source as every India
 * price on the site), cached in memory for a few minutes per symbol+range so
 * flicking between ranges or re-opening a chart doesn't hit Yahoo each time.
 * Never throws: a failed fetch returns the last good candles (or none).
 */

import YahooFinance from "yahoo-finance2";
import type { Market } from "./db/schema-types";
import { MARKET_TZ, RANGE_CONFIG, marketDate, mockCandles, type Candle, type ChartRange } from "./stock-chart";

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

/** Intraday changes often; daily/weekly hardly at all between visits. */
const TTL_INTRADAY_MS = 2 * 60_000;
const TTL_DAILY_MS = 10 * 60_000;

const cache = new Map<string, { candles: Candle[]; at: number }>();

function mockOn(market: Market): boolean {
  return market === "IN" ? process.env.FORCE_MOCK_IN === "true" : process.env.FORCE_MOCK_US === "true";
}

export async function getStockCandles(
  market: Market,
  providerSymbol: string,
  range: ChartRange,
): Promise<{ candles: Candle[]; fetchedAt: number }> {
  const cfg = RANGE_CONFIG[range];
  const key = `${market}:${providerSymbol}:${range}`;
  const now = Date.now();
  const hit = cache.get(key);
  const ttl = cfg.intraday ? TTL_INTRADAY_MS : TTL_DAILY_MS;
  if (hit && now - hit.at < ttl) return { candles: hit.candles, fetchedAt: Math.floor(hit.at / 1000) };

  if (mockOn(market)) {
    let candles = mockCandles(providerSymbol, range, Math.floor(now / 1000));
    if (range === "1D") candles = lastSession(candles, market);
    cache.set(key, { candles, at: now });
    return { candles, fetchedAt: Math.floor(now / 1000) };
  }

  try {
    const period1 = new Date(now - cfg.days * 86_400_000);
    const chart = await yahooFinance.chart(providerSymbol, { period1, interval: cfg.interval });
    const candles: Candle[] = [];
    for (const q of chart.quotes) {
      if (typeof q.close !== "number" || typeof q.open !== "number" || typeof q.high !== "number" || typeof q.low !== "number") continue;
      const t = Math.floor(new Date(q.date).getTime() / 1000);
      if (candles.length && candles[candles.length - 1].t >= t) continue; // Yahoo sometimes repeats the live bar
      candles.push({ t, o: q.open, h: q.high, l: q.low, c: q.close, v: typeof q.volume === "number" ? q.volume : null });
    }
    if (range === "1D") candles.splice(0, candles.length, ...lastSession(candles, market));
    if (candles.length) {
      cache.set(key, { candles, at: now });
      return { candles, fetchedAt: Math.floor(now / 1000) };
    }
  } catch (err) {
    console.error("[stock-history] yahoo chart failed", providerSymbol, range, err);
  }
  if (hit) return { candles: hit.candles, fetchedAt: Math.floor(hit.at / 1000) };
  return { candles: [], fetchedAt: Math.floor(now / 1000) };
}

/** 1D asks Yahoo for 5 days so a weekend/holiday still has a session to show; keep only the latest one. */
function lastSession(candles: Candle[], market: Market): Candle[] {
  if (candles.length === 0) return candles;
  const tz = MARKET_TZ[market];
  const lastDay = marketDate(candles[candles.length - 1].t, tz);
  return candles.filter((c) => marketDate(c.t, tz) === lastDay);
}
