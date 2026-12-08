/**
 * Repository for `alert_rules` - saved smart-filters over incoming
 * alerts (direct ask: "build/edit an alert rule inside the app itself").
 * Same dual Supabase/local-store pattern as every other `lib/db/*.ts`.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { AlertRuleRow, Grade, Market, SignalType } from "./schema-types";

export interface AlertRuleInput {
  name: string;
  market: Market | null;
  signal_type: SignalType | null;
  grades: Grade[] | null;
  sector: string | null;
  industry: string | null;
  min_quality_score: number | null;
  min_vol_ratio: number | null;
  min_mrs: number | null;
  min_rs_rating: number | null;
  enabled: boolean;
}

/** Oldest first, matching how a list of saved rules is normally read/edited. */
export async function listAlertRules(userId: string): Promise<AlertRuleRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("alert_rules")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return data as AlertRuleRow[];
  }
  const store = await readStore();
  return store.alert_rules
    .filter((r) => r.user_id === userId)
    .sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
}

export async function createAlertRule(userId: string, input: AlertRuleInput): Promise<AlertRuleRow> {
  const nowIso = new Date().toISOString();
  const row = { user_id: userId, ...input };
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("alert_rules").insert(row).select().single();
    if (error) throw error;
    return data as AlertRuleRow;
  }
  return mutateStore((store) => {
    const full: AlertRuleRow = { id: crypto.randomUUID(), created_at: nowIso, updated_at: nowIso, ...row };
    store.alert_rules.push(full);
    return full;
  });
}

export async function updateAlertRule(
  userId: string,
  id: string,
  patch: Partial<AlertRuleInput>,
): Promise<void> {
  const updated_at = new Date().toISOString();
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase
      .from("alert_rules")
      .update({ ...patch, updated_at })
      .eq("id", id)
      .eq("user_id", userId);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    const rule = store.alert_rules.find((r) => r.id === id && r.user_id === userId);
    if (rule) Object.assign(rule, patch, { updated_at });
  });
}

export async function deleteAlertRule(userId: string, id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase.from("alert_rules").delete().eq("id", id).eq("user_id", userId);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.alert_rules = store.alert_rules.filter((r) => !(r.id === id && r.user_id === userId));
  });
}
