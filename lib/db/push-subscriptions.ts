/**
 * Phone push subscriptions (migration 0038). Supabase only: with no
 * database (local dev) everything here reads as "nothing subscribed", and a
 * missing table (migration not run yet) is treated the same way, so the
 * rest of the site never breaks because of notifications.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { normalizePushPrefs, type PushPrefs } from "../push/prefs";

export interface PushSubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent: string | null;
  prefs: PushPrefs;
  created_at: string;
}

export interface PushSubscriptionInput {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string | null;
}

/** Postgres "relation does not exist" (42P01) / PostgREST "not in schema cache" (PGRST205). */
function tableMissing(error: { code?: string } | null): boolean {
  return !!error && (error.code === "42P01" || error.code === "PGRST205");
}

export function isPushStorageReady(): boolean {
  return isSupabaseConfigured();
}

export async function listSubscriptions(userId?: string): Promise<PushSubscriptionRow[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = getSupabaseServiceClient();
  let query = supabase.from("push_subscriptions").select("*");
  if (userId) query = query.eq("user_id", userId);
  const { data, error } = await query;
  if (tableMissing(error)) return [];
  if (error) throw error;
  return (data ?? []).map((r) => ({ ...(r as PushSubscriptionRow), prefs: normalizePushPrefs((r as { prefs: unknown }).prefs) }));
}

/** Returns false when the table doesn't exist yet. */
export async function saveSubscription(userId: string, input: PushSubscriptionInput, prefs?: PushPrefs): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const supabase = getSupabaseServiceClient();
  const row: Record<string, unknown> = {
    user_id: userId,
    endpoint: input.endpoint,
    p256dh: input.p256dh,
    auth: input.auth,
    user_agent: input.userAgent,
  };
  if (prefs) row.prefs = prefs;
  const { error } = await supabase.from("push_subscriptions").upsert(row, { onConflict: "endpoint" });
  if (tableMissing(error)) return false;
  if (error) throw error;
  return true;
}

export async function deleteSubscription(userId: string, endpoint: string): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const supabase = getSupabaseServiceClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("user_id", userId).eq("endpoint", endpoint);
  if (error && !tableMissing(error)) throw error;
}

/** Used by the sender to drop phones that no longer exist (HTTP 404/410). */
export async function deleteSubscriptionByEndpoint(endpoint: string): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const supabase = getSupabaseServiceClient();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
}

export async function updatePrefs(userId: string, endpoint: string, prefs: PushPrefs): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const supabase = getSupabaseServiceClient();
  const { error } = await supabase.from("push_subscriptions").update({ prefs }).eq("user_id", userId).eq("endpoint", endpoint);
  if (error && !tableMissing(error)) throw error;
}

/** True the first time a key is claimed; false if it was already sent. */
export async function claimSentKey(key: string): Promise<boolean> {
  if (!isSupabaseConfigured()) return true;
  const supabase = getSupabaseServiceClient();
  const { error } = await supabase.from("push_sent_log").insert({ key });
  if (!error) return true;
  if (error.code === "23505") return false;
  if (tableMissing(error)) return false; // no log table = migration not run = no subscribers either
  throw error;
}
