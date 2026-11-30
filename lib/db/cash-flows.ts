/**
 * Repository for `cash_flows` - the Capital & Return Tracker's deposit/
 * withdrawal/dividend/fee ledger (direct ask). Same dual Supabase/
 * local-store pattern as every other repository in `lib/db/` (DECISIONS.md).
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { CashFlowRow, CashFlowType, Market } from "./schema-types";

export interface CreateCashFlowInput {
  market: Market;
  date: string;
  type: CashFlowType;
  amount: number;
  inr_amount: number | null;
  fx_rate: number | null;
  note: string | null;
}

/** Oldest first - the order XIRR cash flows and a running ledger want. */
export async function listCashFlows(userId: string, market: Market): Promise<CashFlowRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("cash_flows")
      .select("*")
      .eq("user_id", userId)
      .eq("market", market)
      .order("date", { ascending: true });
    if (error) throw error;
    return data as CashFlowRow[];
  }
  const store = await readStore();
  return store.cash_flows
    .filter((c) => c.user_id === userId && c.market === market)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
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

export type CashFlowUpdateInput = Partial<
  Pick<CashFlowRow, "date" | "type" | "amount" | "inr_amount" | "fx_rate" | "note">
>;

export async function updateCashFlow(
  userId: string,
  id: string,
  input: CashFlowUpdateInput,
): Promise<CashFlowRow | null> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("cash_flows")
      .update(input)
      .eq("id", id)
      .eq("user_id", userId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return (data as CashFlowRow) ?? null;
  }

  return mutateStore((store) => {
    const row = store.cash_flows.find((c) => c.id === id && c.user_id === userId);
    if (!row) return null;
    Object.assign(row, input);
    return row;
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
