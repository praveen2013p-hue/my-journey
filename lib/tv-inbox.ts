/**
 * Turns a stored TV Alerts inbox row (alerts_raw body) into what the page
 * shows. Pure, so it's tested without a database.
 */

import type { TvInboxRow } from "./db/alerts";
import { marketFromExchange } from "./market";

export interface TvInboxItem {
  id: number;
  receivedAt: string;
  ticker: string | null;
  exchange: string | null;
  market: "IN" | "US" | null;
  price: number | null;
  interval: string | null;
  /** The user's own words: note, message or the alert name. */
  text: string | null;
  alertName: string | null;
  kind: "price" | "text";
}

function str(v: unknown): string | null {
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  if (typeof v !== "string") return null;
  const t = v.trim();
  // An unfilled TradingView placeholder means the template was pasted into
  // the wrong kind of alert - show nothing rather than "{{close}}".
  if (!t || /^\{\{.*\}\}$/.test(t)) return null;
  return t;
}

function num(v: unknown): number | null {
  const s = str(v);
  if (s === null) return null;
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

export function toTvInboxItem(row: TvInboxRow): TvInboxItem {
  const b = row.body;
  const kind = b.type === "text" ? "text" : "price";
  let ticker = str(b.ticker)?.toUpperCase() ?? null;
  let exchange = str(b.exchange)?.toUpperCase() ?? null;
  // "NSE:SBIN" in the ticker field (TradingView's {{ticker}} is bare, but a
  // hand-typed template may not be).
  if (ticker && ticker.includes(":")) {
    const [ex, t] = ticker.split(":");
    exchange = exchange ?? ex;
    ticker = t || null;
  }
  const market = exchange ? marketFromExchange(exchange) : null;
  return {
    id: row.id,
    receivedAt: row.received_at,
    ticker,
    exchange,
    market,
    price: num(b.price),
    interval: str(b.interval),
    text: str(b.note) ?? str(b.message) ?? null,
    alertName: str(b.alertName),
    kind,
  };
}

/**
 * What to paste into TradingView's alert "Message" box. TradingView fills
 * the {{...}} parts when the alert fires. Only the "note" is typed by hand.
 */
export const PRICE_ALERT_MESSAGE = `{"type":"price","ticker":"{{ticker}}","exchange":"{{exchange}}","price":"{{close}}","interval":"{{interval}}","time":"{{timenow}}","note":"Write your note here"}`;
