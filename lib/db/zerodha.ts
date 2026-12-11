/**
 * Repository for `zerodha_investments` (the Zerodha page, direct ask):
 * amounts kept in Zerodha with a yearly target return and how much of
 * each year's earning stays invested. Private per-user, same dual
 * Supabase/local-store pattern as `habits.ts`.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { ZerodhaInvestmentRow } from "./schema-types";

export type ZerodhaInvestmentInput = Pick<
  ZerodhaInvestmentRow,
  "market" | "name" | "amount" | "start_year" | "years" | "target_pct" | "retain_pct" | "year_plan" | "notes"
>;

/** Supabase hands numeric columns back as numbers, but be safe about strings. */
function normalize(row: ZerodhaInvestmentRow): ZerodhaInvestmentRow {
  return {
    ...row,
    market: row.market === "US" ? "US" : "IN",
    amount: Number(row.amount),
    start_year: Number(row.start_year),
    years: Number(row.years),
    target_pct: Number(row.target_pct),
    retain_pct: Number(row.retain_pct),
    year_plan: Array.isArray(row.year_plan) ? row.year_plan : [],
  };
}

/** Oldest first, so amounts read in the order they were put in. */
export async function listZerodhaInvestments(userId: string): Promise<ZerodhaInvestmentRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("zerodha_investments")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return (data as ZerodhaInvestmentRow[]).map(normalize);
  }
  const store = await readStore();
  return store.zerodha_investments
    .filter((r) => r.user_id === userId)
    .sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
    .map(normalize);
}

export async function createZerodhaInvestment(userId: string, input: ZerodhaInvestmentInput): Promise<ZerodhaInvestmentRow> {
  const row = { user_id: userId, ...input };
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("zerodha_investments").insert(row).select().single();
    if (error) throw error;
    return normalize(data as ZerodhaInvestmentRow);
  }
  return mutateStore((store) => {
    const now = new Date().toISOString();
    const full: ZerodhaInvestmentRow = { id: crypto.randomUUID(), created_at: now, updated_at: now, ...row };
    store.zerodha_investments.push(full);
    return full;
  });
}

export async function updateZerodhaInvestment(
  userId: string,
  id: string,
  input: ZerodhaInvestmentInput,
): Promise<ZerodhaInvestmentRow | null> {
  const patch = { ...input, updated_at: new Date().toISOString() };
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("zerodha_investments")
      .update(patch)
      .eq("id", id)
      .eq("user_id", userId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return data ? normalize(data as ZerodhaInvestmentRow) : null;
  }
  return mutateStore((store) => {
    const row = store.zerodha_investments.find((r) => r.id === id && r.user_id === userId);
    if (!row) return null;
    Object.assign(row, patch);
    return normalize(row);
  });
}

export async function deleteZerodhaInvestment(userId: string, id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase.from("zerodha_investments").delete().eq("id", id).eq("user_id", userId);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.zerodha_investments = store.zerodha_investments.filter((r) => !(r.id === id && r.user_id === userId));
  });
}
