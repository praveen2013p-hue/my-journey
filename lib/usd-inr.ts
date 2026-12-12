/**
 * Live USD/INR rate on the server (Yahoo's USDINR=X, ~15 min delayed),
 * through the shared quote cache - the same ticker the US capital tracker
 * already polls in the browser. Null when the provider has nothing, so
 * callers can say so instead of guessing a rate.
 *
 * MOCK_USDINR_RATE is honoured only in local mock mode (no Supabase), for
 * screenshots in an offline sandbox.
 *
 * Speed (Dec 2026): Dashboard, Net Worth and Personal Space all wait for
 * this rate after their database reads whenever there is a US amount. The
 * in-memory quote cache is empty on every fresh server instance, so most
 * page opens used to make a live trip to Yahoo first. The last good rate
 * is now also kept in Next's shared cache: pages use it at once and it is
 * refreshed in the background every few minutes (Yahoo's own figure is
 * ~15 minutes delayed anyway). A failed lookup is never cached.
 */

import { unstable_cache } from "next/cache";
import { isSupabaseConfigured } from "./db/config";
import { getCachedQuotes } from "./quotes-cache";

const SHARED_REFRESH_SECONDS = 5 * 60;

async function fetchLiveRate(): Promise<number | null> {
  try {
    const quotes = await getCachedQuotes("US", ["USDINR=X"]);
    const price = quotes.get("USDINR=X")?.price;
    if (typeof price === "number" && Number.isFinite(price) && price > 0) return price;
  } catch {
    // fall through
  }
  return null;
}

class NoRateError extends Error {}

const sharedRate = unstable_cache(
  async () => {
    const rate = await fetchLiveRate();
    // Throwing keeps a miss out of the cache, so the next page asks again.
    if (rate === null) throw new NoRateError("no USD/INR rate right now");
    return rate;
  },
  ["usd-inr-rate-v1"],
  { revalidate: SHARED_REFRESH_SECONDS },
);

export async function getUsdInrRate(): Promise<number | null> {
  let rate: number | null = null;
  try {
    rate = await sharedRate();
  } catch (error) {
    // No shared cache here (tests, scripts): ask directly. A plain "no rate
    // right now" was already a live attempt, so don't ask twice.
    if (!(error instanceof NoRateError)) rate = await fetchLiveRate();
  }
  if (rate !== null) return rate;
  const mock = Number(process.env.MOCK_USDINR_RATE);
  if (!isSupabaseConfigured() && Number.isFinite(mock) && mock > 0) return mock;
  return null;
}
