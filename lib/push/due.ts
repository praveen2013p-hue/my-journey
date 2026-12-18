/**
 * Works out which "due soon" and "stop-loss hit" notifications to send.
 * Pure (no database, no clock), so it is unit tested. Dates are IST
 * calendar days, yyyy-mm-dd.
 */

import type { PushMessage } from "./prefs";

/** Days before a due date we remind on (and the day itself). */
export const DUE_LEAD_DAYS = [7, 3, 1, 0];

function dayNumber(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

export function daysUntil(dueIso: string, todayIso: string): number {
  return dayNumber(dueIso) - dayNumber(todayIso);
}

function when(days: number): string {
  return days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
}

export interface DueVaultItem {
  id: string;
  title: string;
  institution: string;
  due_date: string | null;
}

/** Vault premiums / EMIs / maturities, reminded 7, 3 and 1 days ahead and on the day. */
export function vaultDueMessages(items: DueVaultItem[], todayIso: string): Array<{ key: string; message: PushMessage }> {
  const out: Array<{ key: string; message: PushMessage }> = [];
  for (const item of items) {
    if (!item.due_date) continue;
    const days = daysUntil(item.due_date, todayIso);
    if (!DUE_LEAD_DAYS.includes(days)) continue;
    const name = item.institution ? `${item.title} (${item.institution})` : item.title;
    out.push({
      key: `vault:${item.id}:${item.due_date}:${days}`,
      message: { type: "due", title: "Due " + when(days), body: name, url: "/vault", tag: `vault-${item.id}` },
    });
  }
  return out;
}

export interface SipHolding {
  id: string;
  scheme_name: string;
  sip_amount: number;
  sip_day: number | null;
  status: string;
}

/** The SIP day in the month `todayIso` falls in, clamped to that month's length (31 -> 30 in April). */
function sipDateThisMonth(sipDay: number, todayIso: string): string {
  const [y, m] = todayIso.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const d = Math.min(sipDay, last);
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Active SIPs: a heads-up the day before and on the day. */
export function sipDueMessages(holdings: SipHolding[], todayIso: string): Array<{ key: string; message: PushMessage }> {
  const out: Array<{ key: string; message: PushMessage }> = [];
  for (const h of holdings) {
    if (h.status !== "active" || !h.sip_day || !(h.sip_amount > 0)) continue;
    const date = sipDateThisMonth(h.sip_day, todayIso);
    const days = daysUntil(date, todayIso);
    if (days !== 0 && days !== 1) continue;
    out.push({
      key: `sip:${h.id}:${date}:${days}`,
      message: {
        type: "due",
        title: `SIP ${when(days)}`,
        body: `${h.scheme_name}: keep ₹${Math.round(h.sip_amount).toLocaleString("en-IN")} ready`,
        url: "/mutual-funds",
        tag: `sip-${h.id}`,
      },
    });
  }
  return out;
}

export interface OpenTradeForStop {
  id: string;
  ticker: string;
  stop_loss: number | null;
  market?: "IN" | "US";
}

/** An open trade whose live price is at or under its stop-loss. One message per trade per day. */
export function stopLossMessages(
  trades: OpenTradeForStop[],
  prices: Map<string, number>,
  todayIso: string,
): Array<{ key: string; message: PushMessage }> {
  const out: Array<{ key: string; message: PushMessage }> = [];
  for (const t of trades) {
    const price = prices.get(t.ticker);
    if (t.stop_loss === null || !(t.stop_loss > 0) || price === undefined || !(price > 0)) continue;
    if (price > t.stop_loss) continue;
    out.push({
      key: `stop:${t.id}:${todayIso}`,
      message: {
        type: "targets",
        title: `${t.ticker} hit its stop-loss`,
        body: `Price ${price} is at or below your stop ${t.stop_loss}.`,
        url: t.market === "US" ? "/us-market-business" : "/in-market-business",
        tag: `stop-${t.id}`,
      },
    });
  }
  return out;
}
