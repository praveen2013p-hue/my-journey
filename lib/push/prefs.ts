/** What kinds of phone notification exist, and the on/off kept per phone. */

export const PUSH_TYPES = ["alerts", "targets", "due"] as const;
export type PushType = (typeof PUSH_TYPES)[number];
export type PushPrefs = Record<PushType, boolean>;

export const PUSH_TYPE_INFO: Record<PushType, { emoji: string; title: string; help: string }> = {
  alerts: { emoji: "📡", title: "TradingView alerts", help: "When a new alert reaches the site." },
  targets: { emoji: "🎯", title: "Price levels", help: "When an open trade falls to its stop-loss." },
  due: { emoji: "📅", title: "Due dates", help: "Vault premiums, EMIs, maturities and SIP days." },
};

export const DEFAULT_PUSH_PREFS: PushPrefs = { alerts: true, targets: true, due: true };

/** Anything unreadable falls back to "on" so a bad row never silences everything. */
export function normalizePushPrefs(raw: unknown): PushPrefs {
  const out = { ...DEFAULT_PUSH_PREFS };
  if (raw && typeof raw === "object") {
    for (const t of PUSH_TYPES) {
      const v = (raw as Record<string, unknown>)[t];
      if (typeof v === "boolean") out[t] = v;
    }
  }
  return out;
}

export interface PushMessage {
  type: PushType;
  title: string;
  body: string;
  /** Page to open when the notification is tapped. */
  url: string;
  /** Same tag replaces an earlier notification instead of stacking. */
  tag?: string;
}
