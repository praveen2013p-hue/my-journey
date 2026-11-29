/**
 * Repository for `cash_flows` - the Capital & Return Tracker's deposit/
 * withdrawal/dividend/fee ledger (direct ask). Same dual Supabase/
 * local-store pattern as every other repository in `lib/db/` (DECISIONS.md).
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { CashFlowRow, CashFlowType } from "./schema-types";

export interface CreateCashFlowInput {
  date: string;
  type: CashFlowType;
  amount: number;
  inr_amount: number | null;
  fx_rate: number | null;
  note: string | null;
}

/** Oldest first - the order XIRR cash flows and a running ledger want. */
export async function listCashFlows(userId: string): Promise<CashFlowRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("cash_flows")
      .select("*")
      .eq("user_id", userId)
      .order("date", { ascending: true });
    if (error) throw error;
    return data as CashFlowRow[];
  }
  const store = await readStore();
  return store.cash_flows.filter((c) => c.user_id === userId).sort((a, b) => (a.date < b.date ? -1 : 1));
}

export async function createCashFlow(userId: string, input: CreateCashFlowInput): Promise<CashFlowRow> {
  const row = { user_id: userId, ...input };

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("cash_flows").insert(row).select().single();
    if (error) throw error;
    return data as CashFlowRow;
  }

  return mutateStore((store) => {
    const full: CashFlowRow = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row };
    store.cash_flows.push(full);
    return full;
  });
}

export async function deleteCashFlow(userId: string, id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase.from("cash_flows").delete().eq("id", id).eq("user_id", userId);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.cash_flows = store.cash_flows.filter((c) => !(c.id === id && c.user_id === userId));
  });
}
