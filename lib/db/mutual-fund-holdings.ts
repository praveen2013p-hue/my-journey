/**
 * Repository for `mutual_fund_holdings` (migration 0036): the schemes a
 * profile holds, for the "Invested funds" tab. Scoped by (userId,
 * profileId) like mutual_fund_entries.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { MutualFundHoldingRow } from "./schema-types";

export type HoldingInput = Omit<MutualFundHoldingRow, "id" | "user_id" | "profile_id" | "created_at" | "updated_at">;

/** Missing table (migration not applied yet) reads as "no funds" instead of breaking the whole page. */
function isMissingTable(error: { code?: string; message?: string }): boolean {
  return error.code === "42P01" || error.code === "PGRST205" || (/mutual_fund_holdings/.test(error.message ?? "") && /does not exist|schema cache/.test(error.message ?? ""));
}

export async function listMutualFundHoldings(userId: string, profileId: string): Promise<MutualFundHoldingRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("mutual_fund_holdings")
      .select("*")
      .eq("user_id", userId)
      .eq("profile_id", profileId)
      .order("created_at", { ascending: true });
    if (error) {
      if (isMissingTable(error)) return [];
      throw error;
    }
    return (data as MutualFundHoldingRow[]).map(normalise);
  }
  const store = await readStore();
  return store.mutual_fund_holdings
    .filter((h) => h.user_id === userId && h.profile_id === profileId)
    .sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
}

export async function getMutualFundHolding(userId: string, id: string): Promise<MutualFundHoldingRow | null> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("mutual_fund_holdings").select("*").eq("id", id).eq("user_id", userId).maybeSingle();
    if (error) throw error;
    return data ? normalise(data as MutualFundHoldingRow) : null;
  }
  const store = await readStore();
  return store.mutual_fund_holdings.find((h) => h.id === id && h.user_id === userId) ?? null;
}

export async function createMutualFundHolding(userId: string, profileId: string, input: HoldingInput): Promise<MutualFundHoldingRow> {
  const now = new Date().toISOString();
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("mutual_fund_holdings")
      .insert({ user_id: userId, profile_id: profileId, ...input })
      .select()
      .single();
    if (error) throw error;
    return normalise(data as MutualFundHoldingRow);
  }
  return mutateStore((store) => {
    const row: MutualFundHoldingRow = { id: crypto.randomUUID(), user_id: userId, profile_id: profileId, ...input, created_at: now, updated_at: now };
    store.mutual_fund_holdings.push(row);
    return row;
  });
}

export async function updateMutualFundHolding(userId: string, id: string, input: Partial<HoldingInput>): Promise<MutualFundHoldingRow | null> {
  const updated_at = new Date().toISOString();
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("mutual_fund_holdings")
      .update({ ...input, updated_at })
      .eq("id", id)
      .eq("user_id", userId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return data ? normalise(data as MutualFundHoldingRow) : null;
  }
  return mutateStore((store) => {
    const row = store.mutual_fund_holdings.find((h) => h.id === id && h.user_id === userId);
    if (!row) return null;
    Object.assign(row, input, { updated_at });
    return row;
  });
}

export async function deleteMutualFundHolding(userId: string, id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase.from("mutual_fund_holdings").delete().eq("id", id).eq("user_id", userId);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.mutual_fund_holdings = store.mutual_fund_holdings.filter((h) => !(h.id === id && h.user_id === userId));
  });
}

/** Postgres numerics can arrive as strings; make every number a number. */
function normalise(row: MutualFundHoldingRow): MutualFundHoldingRow {
  const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return {
    ...row,
    sip_amount: Number(row.sip_amount ?? 0),
    invested_amount: Number(row.invested_amount ?? 0),
    units: n(row.units),
    current_value: n(row.current_value),
    nav: n(row.nav),
    sip_day: row.sip_day === null || row.sip_day === undefined ? null : Number(row.sip_day),
  };
}
