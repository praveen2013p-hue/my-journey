/**
 * Live USD/INR rate on the server (Yahoo's USDINR=X, ~15 min delayed),
 * through the shared quote cache - the same ticker the US capital tracker
 * already polls in the browser. Null when the provider has nothing, so
 * callers can say so instead of guessing a rate.
 *
 * MOCK_USDINR_RATE is honoured only in local mock mode (no Supabase), for
 * screenshots in an offline sandbox.
 */

import { isSupabaseConfigured } from "./db/config";
import { getCachedQuotes } from "./quotes-cache";

export async function getUsdInrRate(): Promise<number | null> {
  try {
    const quotes = await getCachedQuotes("US", ["USDINR=X"]);
    const price = quotes.get("USDINR=X")?.price;
    if (typeof price === "number" && Number.isFinite(price) && price > 0) return price;
  } catch {
    // fall through
  }
  const mock = Number(process.env.MOCK_USDINR_RATE);
  if (!isSupabaseConfigured() && Number.isFinite(mock) && mock > 0) return mock;
  return null;
}
