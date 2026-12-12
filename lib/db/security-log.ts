/**
 * Shared login lockout counters and the vault view log (migration 0037).
 * Safe before the migration: a missing table means "not available" and
 * callers fall back (lockout stays in memory, views go unlogged).
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";

function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "PGRST205" || error.code === "42P01" || /does not exist|schema cache/i.test(error.message ?? "");
}

export interface LockoutRow {
  key: string;
  failures: string[];
  locked_until: string | null;
}

/** Rows for the given keys, or null when the table isn't there / not on Supabase. */
export async function readLockouts(keys: string[]): Promise<LockoutRow[] | null> {
  if (!isSupabaseConfigured() || keys.length === 0) return null;
  const { data, error } = await getSupabaseServiceClient().from("login_lockouts").select("key, failures, locked_until").in("key", keys);
  if (isMissingTable(error)) return null;
  if (error) throw error;
  return (data as LockoutRow[]) ?? [];
}

export async function writeLockout(row: LockoutRow): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const { error } = await getSupabaseServiceClient()
    .from("login_lockouts")
    .upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error && !isMissingTable(error)) throw error;
}

export async function deleteLockouts(keys: string[]): Promise<void> {
  if (!isSupabaseConfigured() || keys.length === 0) return;
  const { error } = await getSupabaseServiceClient().from("login_lockouts").delete().in("key", keys);
  if (error && !isMissingTable(error)) throw error;
}

export interface VaultViewRow {
  item_id: string;
  viewer_email: string;
  viewed_at: string;
}

export async function logVaultView(itemId: string, viewerEmail: string): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const { error } = await getSupabaseServiceClient().from("vault_access_log").insert({ item_id: itemId, viewer_email: viewerEmail });
  if (error && !isMissingTable(error)) console.error("[vault] could not log view", error);
}

/** Latest view per item, for the "last shown" line in the Vault. Empty when unavailable. */
export async function latestVaultViews(itemIds: string[]): Promise<Record<string, VaultViewRow>> {
  if (!isSupabaseConfigured() || itemIds.length === 0) return {};
  const { data, error } = await getSupabaseServiceClient()
    .from("vault_access_log")
    .select("item_id, viewer_email, viewed_at")
    .in("item_id", itemIds)
    .order("viewed_at", { ascending: false })
    .limit(500);
  if (error) {
    if (!isMissingTable(error)) console.error("[vault] could not read view log", error);
    return {};
  }
  const out: Record<string, VaultViewRow> = {};
  for (const row of (data as VaultViewRow[]) ?? []) if (!out[row.item_id]) out[row.item_id] = row;
  return out;
}
