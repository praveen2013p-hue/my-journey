/**
 * Sidebar drag-and-drop customization (direct ask: "full customization
 * freedom where i can place one section into other by dragging
 * dropping"). Pure data/validation here, no React - importable from
 * server code (`lib/db/settings.ts`'s default-layout computation) without
 * pulling in `components/icons.tsx`, which `components/Sidebar.tsx` pairs
 * with this registry's ids separately.
 *
 * Dashboard and Settings are NOT part of this - they stay fixed anchors
 * (top and bottom) per the user's own choice when this was scoped, same
 * as before this feature existed.
 */

import type { NavLayout, NavLayoutSection } from "./db/schema-types";

export type { NavLayout, NavLayoutSection };

export const NAV_ITEM_IDS = [
  "breakouts",
  "pullbacks",
  "sectors",
  "us_market_business",
  "in_market_business",
  "net_worth",
  "mutual_funds",
  "nps",
  "personal_space",
  "vault",
] as const;

export type NavItemId = (typeof NAV_ITEM_IDS)[number];

const NAV_ITEM_ID_SET = new Set<string>(NAV_ITEM_IDS);

export interface NavItemMeta {
  href: string;
  label: string;
}

/** href/label only - `components/Sidebar.tsx` pairs each id with its icon component and, for "mutual_funds", its own special tree rendering. */
export const NAV_ITEM_REGISTRY: Record<NavItemId, NavItemMeta> = {
  breakouts: { href: "/breakouts", label: "Breakouts" },
  pullbacks: { href: "/pullbacks", label: "Pullbacks" },
  sectors: { href: "/sectors", label: "Sectors" },
  us_market_business: { href: "/us-market-business", label: "US Market Business" },
  in_market_business: { href: "/in-market-business", label: "Indian Market Business" },
  net_worth: { href: "/net-worth", label: "Net Worth" },
  mutual_funds: { href: "/mutual-funds", label: "Mutual Funds" },
  nps: { href: "/nps", label: "NPS" },
  personal_space: { href: "/personal-space", label: "Personal Space" },
  vault: { href: "/vault", label: "Family Vault" },
};

/** The 5 pre-existing renameable labels, read once to seed a user's very first layout - so an already-customized label (e.g. "Screener") carries over instead of resetting to the hardcoded default. */
export interface LegacyNavLabels {
  scanner: string;
  trading: string;
  longTerm: string;
  journals: string;
  vault: string;
}

/** The grouping this app shipped with before drag-and-drop existed - only ever used to seed a user's first layout. */
export function defaultNavLayout(labels: LegacyNavLabels): NavLayout {
  return {
    sections: [
      { id: "scanner", label: labels.scanner, itemIds: ["breakouts", "pullbacks", "sectors"] },
      { id: "trading", label: labels.trading, itemIds: ["us_market_business", "in_market_business"] },
      { id: "investment", label: labels.longTerm, itemIds: ["net_worth", "mutual_funds", "nps"] },
      { id: "journals", label: labels.journals, itemIds: ["personal_space"] },
      { id: "family", label: labels.vault, itemIds: ["vault"] },
    ],
  };
}

/**
 * A layout is valid when every known nav item appears in exactly one
 * section (no duplicates, nothing missing, nothing unknown), every
 * section has a non-empty id and label, and section ids are unique.
 * Empty sections are allowed (a placeholder the user made room for).
 */
export function isValidNavLayout(value: unknown): value is NavLayout {
  if (typeof value !== "object" || value === null) return false;
  const sections = (value as { sections?: unknown }).sections;
  if (!Array.isArray(sections)) return false;

  const seenSectionIds = new Set<string>();
  const seenItemIds = new Set<string>();

  for (const section of sections) {
    if (typeof section !== "object" || section === null) return false;
    const { id, label, itemIds } = section as Record<string, unknown>;
    if (typeof id !== "string" || !id.trim()) return false;
    if (typeof label !== "string" || !label.trim()) return false;
    if (!Array.isArray(itemIds)) return false;
    if (seenSectionIds.has(id)) return false;
    seenSectionIds.add(id);

    for (const itemId of itemIds) {
      if (typeof itemId !== "string" || !NAV_ITEM_ID_SET.has(itemId)) return false;
      if (seenItemIds.has(itemId)) return false;
      seenItemIds.add(itemId);
    }
  }

  return seenItemIds.size === NAV_ITEM_IDS.length;
}
