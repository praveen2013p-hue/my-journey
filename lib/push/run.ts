/** The scheduled checks behind the daily notification cron (app/api/cron/notify). */

import { getSupabaseServiceClient, isSupabaseConfigured } from "../db/config";
import { claimSentKey } from "../db/push-subscriptions";
import { listVaultItems } from "../db/vault-items";
import type { Market } from "../db/schema-types";
import { getCachedQuotes } from "../quotes-cache";
import { sipDueMessages, stopLossMessages, vaultDueMessages, type SipHolding } from "./due";
import { sendPush } from "./send";

/** Today's date in India (yyyy-mm-dd) - due dates are calendar days there. */
export function todayIst(now: Date = new Date()): string {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

export async function runDueCheck(now: Date = new Date()): Promise<{ sent: number }> {
  if (!isSupabaseConfigured()) return { sent: 0 };
  const today = todayIst(now);
  let sent = 0;

  // Vault is shared by both accounts, so everyone gets these.
  const vault = await listVaultItems();
  for (const { key, message } of vaultDueMessages(vault, today)) {
    if (await claimSentKey(key)) sent += await sendPush(message);
  }

  const supabase = getSupabaseServiceClient();
  const { data } = await supabase.from("mutual_fund_holdings").select("id,user_id,scheme_name,sip_amount,sip_day,status").eq("status", "active");
  const holdings = (data ?? []) as Array<SipHolding & { user_id: string }>;
  for (const h of holdings) {
    for (const { key, message } of sipDueMessages([h], today)) {
      if (await claimSentKey(key)) sent += await sendPush(message, h.user_id);
    }
  }
  return { sent };
}

export async function runPriceCheck(now: Date = new Date()): Promise<{ sent: number }> {
  if (!isSupabaseConfigured()) return { sent: 0 };
  const today = todayIst(now);
  const supabase = getSupabaseServiceClient();
  const { data } = await supabase
    .from("trades")
    .select("id,user_id,market,ticker,stop_loss")
    .is("sell_date", null)
    .not("stop_loss", "is", null);
  const trades = (data ?? []) as Array<{ id: string; user_id: string; market: Market; ticker: string; stop_loss: number }>;
  let sent = 0;
  for (const market of ["IN", "US"] as const) {
    const mine = trades.filter((t) => t.market === market);
    if (mine.length === 0) continue;
    const quotes = await getCachedQuotes(market, [...new Set(mine.map((t) => t.ticker))]);
    const prices = new Map<string, number>();
    for (const [symbol, q] of quotes) prices.set(symbol, q.price);
    for (const t of mine) {
      for (const { key, message } of stopLossMessages([{ ...t, market }], prices, today)) {
        if (await claimSentKey(key)) sent += await sendPush(message, t.user_id);
      }
    }
  }
  return { sent };
}
