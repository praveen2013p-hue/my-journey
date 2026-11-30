/**
 * Repository for `trade_executions` - one row per individual buy or sell
 * in the Capital & Return Tracker ("US Market Business", direct ask).
 * Distinct from the older `trades` table (lib/db/trades.ts), which
 * Performance/Weekly Review still read from - the two are unrelated data
 * sets. Same dual Supabase/local-store pattern as every other repository
 * in `lib/db/` (DECISIONS.md).
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { Market, TradeExecutionRow, TradeSide } from "./schema-types";

export interface CreateExecutionInput {
  market: Market;
  date: string;
  symbol: string;
  side: TradeSide;
  qty: number;
  price: number;
  fees: number;
  strategy_tag_id: string | null;
  stop_loss: number | null;
  alert_id: string | null;
  notes: string | null;
}

/** Oldest first - the order FIFO matching (lib/fifo.ts) needs. */
export async function listTradeExecutions(userId: string, market: Market): Promise<TradeExecutionRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("trade_executions")
      .select("*")
      .eq("user_id", userId)
      .eq("market", market)
      .order("date", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) throw error;
    return data as TradeExecutionRow[];
  }
  const store = await readStore();
  return store.trade_executions
    .filter((e) => e.user_id === userId && e.market === market)
    .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.created_at < b.created_at ? -1 : 1));
}

export async function createTradeExecution(
  userId: string,
  input: CreateExecutionInput,
): Promise<TradeExecutionRow> {
  const row = { user_id: userId, ...input };

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("trade_executions").insert(row).select().single();
    if (error) throw error;
    return data as TradeExecutionRow;
  }

  return mutateStore((store) => {
    const full: TradeExecutionRow = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row };
    store.trade_executions.push(full);
    return full;
  });
}

export type TradeExecutionUpdateInput = Partial<
  Pick<TradeExecutionRow, "date" | "qty" | "price" | "fees" | "strategy_tag_id" | "stop_loss" | "notes">
>;

export async function updateTradeExecution(
  userId: string,
  id: string,
  input: TradeExecutionUpdateInput,
): Promise<TradeExecutionRow | null> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("trade_executions")
      .update(input)
      .eq("id", id)
      .eq("user_id", userId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return (data as TradeExecutionRow) ?? null;
  }

  return mutateStore((store) => {
    const row = store.trade_executions.find((e) => e.id === id && e.user_id === userId);
    if (!row) return null;
    Object.assign(row, input);
    return row;
  });
}

export async function deleteTradeExecution(userId: string, id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase.from("trade_executions").delete().eq("id", id).eq("user_id", userId);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.trade_executions = store.trade_executions.filter((e) => !(e.id === id && e.user_id === userId));
  });
}
