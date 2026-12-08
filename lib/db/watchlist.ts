/**
 * Repository for `watchlist_items` - tickers a user is watching
 * independent of any specific alert, added via the "Add to ▾" menu
 * on Breakouts/Pullbacks/Sectors or the Watchlist tab itself. Same dual
 * Supabase/local-store pattern as `notes.ts`, same composite-key upsert
 * convention (user_id, market, ticker).
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { Market, WatchlistItemRow } from "./schema-types";

export interface AddToWatchlistInput {
  market: Market;
  ticker: string;
  exchange: string;
  sector: string | null;
  industry: string | null;
}

/** Newest-added first, matching how a watchlist is normally read. */
export async function listWatchlist(userId: string): Promise<WatchlistItemRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("watchlist_items")
      .select("*")
      .eq("user_id", userId)
      .order("added_at", { ascending: false });
    if (error) throw error;
    return data as WatchlistItemRow[];
  }
  const store = await readStore();
  return store.watchlist_items
    .filter((w) => w.user_id === userId)
    .sort((a, b) => (a.added_at < b.added_at ? 1 : -1));
}

/** `"market:ticker"` keys only, for a cheap per-row "is this watchlisted?" lookup on Breakouts/Pullbacks/Sectors. */
export async function listWatchlistKeys(userId: string): Promise<Set<string>> {
  const rows = await listWatchlist(userId);
  return new Set(rows.map((r) => `${r.market}:${r.ticker}`));
}

/** Idempotent - adding an already-watchlisted ticker just refreshes its metadata, never duplicates. */
export async function addToWatchlist(userId: string, input: AddToWatchlistInput): Promise<void> {
  const added_at = new Date().toISOString();
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase.from("watchlist_items").upsert(
      { user_id: userId, ...input, added_at },
      { onConflict: "user_id,market,ticker" },
    );
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    const existing = store.watchlist_items.find(
      (w) => w.user_id === userId && w.market === input.market && w.ticker === input.ticker,
    );
    if (existing) {
      existing.exchange = input.exchange;
      existing.sector = input.sector;
      existing.industry = input.industry;
      return;
    }
    store.watchlist_items.push({ user_id: userId, ...input, added_at });
  });
}

export async function removeFromWatchlist(userId: string, market: Market, ticker: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase
      .from("watchlist_items")
      .delete()
      .eq("user_id", userId)
      .eq("market", market)
      .eq("ticker", ticker);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.watchlist_items = store.watchlist_items.filter(
      (w) => !(w.user_id === userId && w.market === market && w.ticker === ticker),
    );
  });
}
