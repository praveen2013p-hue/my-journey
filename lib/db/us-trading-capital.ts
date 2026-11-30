/**
 * Read-only repository for `us_trading_capital_entries` - the old, manual
 * month-by-month US swing-trading capital tracker this app replaced with
 * the Capital & Return Tracker (deposits/trades/positions, "US Market
 * Business"). Kept only so a user who still has old entries can one-time
 * import them as deposits/withdrawals (app/api/us-market-business/
 * import-as-cash-flows/route.ts) - nothing writes to this table anymore.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { readStore } from "./local-store";
import type { UsTradingCapitalEntryRow } from "./schema-types";

export async function listUsTradingCapitalEntries(userId: string): Promise<UsTradingCapitalEntryRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("us_trading_capital_entries")
      .select("*")
      .eq("user_id", userId)
      .order("month", { ascending: true });
    if (error) throw error;
    return data as UsTradingCapitalEntryRow[];
  }
  const store = await readStore();
  return store.us_trading_capital_entries
    .filter((e) => e.user_id === userId)
    .sort((a, b) => (a.month < b.month ? -1 : 1));
}
