import type { SectorMapSeed } from "../sector-map-seed";
import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, nextSeq, readStore, registerTestCacheReset } from "./local-store";
import type { Market, SectorMapRow } from "./schema-types";

// `unstable_cache`/`revalidateTag` need a live Next.js request context
// (they throw "incrementalCache missing" when a lib function is called
// directly, e.g. from this test suite or an orchestrator job) - so this is
// a plain in-memory cache instead, same pattern lib/use-regime.ts already
// uses client-side. It only helps within one warm server instance (a cold
// Vercel serverless instance starts empty), but that's the honest ceiling
// for a 2-person app anyway, and it works identically in tests and at
// runtime with no framework dependency.
const CACHE_TTL_MS = 60 * 60 * 1000;
const cache = new Map<Market, { rows: SectorMapRow[]; fetchedAt: number }>();

export async function seedSectorMapIfEmpty(seed: SectorMapSeed[]): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { count, error } = await supabase
      .from("sector_map")
      .select("id", { count: "exact", head: true });
    if (error) throw error;
    if (count && count > 0) return;
    const { error: insertError } = await supabase
      .from("sector_map")
      .insert(seed.map((s) => ({ ...s, provider_symbol: s.tv_symbol })));
    if (insertError) throw insertError;
    return;
  }

  await mutateStore((store) => {
    if (store.sector_map.length > 0) return;
    for (const s of seed) {
      store.sector_map.push({
        id: nextSeq(store, "sector_map"),
        market: s.market,
        display_name: s.display_name,
        tv_symbol: s.tv_symbol,
        provider_symbol: s.tv_symbol,
        kind: s.kind,
      });
    }
  });
}

async function listSectorMapUncached(market: Market): Promise<SectorMapRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("sector_map").select("*").eq("market", market);
    if (error) throw error;
    return data as SectorMapRow[];
  }
  const store = await readStore();
  return store.sector_map.filter((s) => s.market === market);
}

/**
 * Nearly every page (Sectors, Watchlist, Dashboard) reads this
 * on every render, but it only ever changes via a handful of rare Settings
 * actions (confirming a sector's symbol) - each of those calls
 * `invalidateSectorMapCache()` below, so this is safe to cache for a full
 * hour rather than round-tripping Supabase on every page load.
 */
export async function listSectorMap(market: Market): Promise<SectorMapRow[]> {
  const cached = cache.get(market);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached.rows;

  const rows = await listSectorMapUncached(market);
  cache.set(market, { rows, fetchedAt: Date.now() });
  return rows;
}

function invalidateSectorMapCache(): void {
  cache.clear();
}

registerTestCacheReset(invalidateSectorMapCache);

export async function getSectorMapEntry(
  market: Market,
  displayName: string,
): Promise<SectorMapRow | null> {
  const rows = await listSectorMap(market);
  return rows.find((s) => s.display_name === displayName) ?? null;
}
