import type { PushMessage } from "./prefs";

/** Turns a TradingView alert body into a short phone message. */
export function alertPushMessage(body: Record<string, unknown>): PushMessage | null {
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  if (body.type === "stage2") {
    const ticker = str(body.ticker) ?? "A stock";
    const signal = str(body.signal) ?? "alert";
    return { type: "alerts", title: `${ticker}: ${signal}`, body: "New TradingView alert", url: "/tv-alerts", tag: "tv-alert" };
  }
  if (body.type === "price") {
    const ticker = str(body.ticker) ?? "A stock";
    const price = typeof body.price === "number" || typeof body.price === "string" ? ` at ${body.price}` : "";
    return { type: "alerts", title: `${ticker} price alert`, body: `Triggered${price}`, url: "/tv-alerts", tag: "tv-alert" };
  }
  if (body.type === "text") {
    const msg = str(body.message);
    if (!msg) return null;
    return { type: "alerts", title: "TradingView alert", body: msg.slice(0, 140), url: "/tv-alerts", tag: "tv-alert" };
  }
  // Weekly sector-board snapshots are not worth a buzz.
  return null;
}
