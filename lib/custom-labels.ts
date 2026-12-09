/**
 * "Rename anything" (direct ask: full freedom to rename everything, with the
 * renames kept private). Your own names for every page, shown in the sidebar
 * and on each page's heading. Stored per user inside `user_settings.nav_layout`
 * (already a per-user JSON column, so no migration), never in a URL or
 * anywhere another login can read.
 */
import { NAV_ITEM_IDS, NAV_ITEM_REGISTRY } from "./nav-layout";

export type CustomLabels = Record<string, string>;

export const MAX_LABEL_LENGTH = 40;

/** Every renameable page, in sidebar order, with its built-in name. */
export const DEFAULT_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  ...Object.fromEntries(NAV_ITEM_IDS.map((id) => [id, NAV_ITEM_REGISTRY[id].label])),
  watchlist: "Watchlist",
  alert_rules: "Alert Rules",
  settings: "Settings",
};

export const LABEL_KEYS = Object.keys(DEFAULT_LABELS);

/** Built-in page title → label key, so a page heading can find its custom name without every page passing a key. */
export const TITLE_TO_KEY: Record<string, string> = Object.fromEntries(
  Object.entries(DEFAULT_LABELS).map(([key, label]) => [label, key]),
);

/** Keeps only known keys with a non-empty name that differs from the default; trims and caps the length. */
export function sanitizeLabels(input: unknown): CustomLabels {
  const out: CustomLabels = {};
  if (typeof input !== "object" || input === null || Array.isArray(input)) return out;
  for (const [key, raw] of Object.entries(input as Record<string, unknown>)) {
    if (!(key in DEFAULT_LABELS) || typeof raw !== "string") continue;
    const name = raw.trim().replace(/\s+/g, " ").slice(0, MAX_LABEL_LENGTH);
    if (name && name !== DEFAULT_LABELS[key]) out[key] = name;
  }
  return out;
}

export function labelFor(labels: CustomLabels | undefined, key: string): string {
  return labels?.[key] ?? DEFAULT_LABELS[key] ?? key;
}
