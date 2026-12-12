/**
 * Full-site looks (Settings > You & look). A look is a complete palette:
 * colours, page background scenery, sidebar, cards, charts. Each one sits on
 * a base mode (dark or light) so everything already written for
 * [data-theme="light"] keeps working; the look itself is <html data-look>.
 *
 * Saved per login without a migration: the base mode goes in
 * user_settings.theme (its check constraint only allows dark/light) and the
 * look id in the user_settings.nav_layout JSON (`look`), next to the private
 * page names. A cookie (LOOK_COOKIE) lets the root layout stamp it on the
 * first HTML, so there's no flash.
 */
export type Mode = "dark" | "light";

export const LOOK_IDS = ["classic-dark", "classic-light", "forest", "sunrise", "moonlit"] as const;
export type LookId = (typeof LOOK_IDS)[number];

export interface LookInfo {
  id: LookId;
  name: string;
  tagline: string;
  mode: Mode;
  emoji: string;
  /** Browser/phone status-bar colour. */
  themeColor: string;
  /** Preview swatches: background, panel, accent, growth. */
  swatch: { bg: string; panel: string; accent: string; grow: string; sky: string };
  /** The look the sidebar day/night button jumps to. */
  partner: LookId;
}

export const LOOKS: readonly LookInfo[] = [
  {
    id: "forest",
    name: "Emerald Forest",
    tagline: "Deep green woods, old gold. Money that grows like trees.",
    mode: "dark",
    emoji: "🌲",
    themeColor: "#0b1712",
    swatch: { bg: "#0b1712", panel: "#13241b", accent: "#d9b45a", grow: "#5fd08f", sky: "#163526" },
    partner: "sunrise",
  },
  {
    id: "sunrise",
    name: "Golden Sunrise",
    tagline: "Warm morning light, honey and coral. A fresh start every day.",
    mode: "light",
    emoji: "🌅",
    themeColor: "#fff4e6",
    swatch: { bg: "#fff6ec", panel: "#fffdf9", accent: "#d9822b", grow: "#2f9a5c", sky: "#ffd9a8" },
    partner: "forest",
  },
  {
    id: "moonlit",
    name: "Moonlit Garden",
    tagline: "Indigo night, silver moon, glowing leaves. Calm after the market.",
    mode: "dark",
    emoji: "🌙",
    themeColor: "#0c1022",
    swatch: { bg: "#0c1022", panel: "#151b33", accent: "#e6cd8a", grow: "#6fe0b8", sky: "#27305a" },
    partner: "sunrise",
  },
  {
    id: "classic-dark",
    name: "Classic Night",
    tagline: "The original charcoal and gold.",
    mode: "dark",
    emoji: "✨",
    themeColor: "#16171a",
    swatch: { bg: "#16171a", panel: "#1e2024", accent: "#c9a24a", grow: "#3dbe7a", sky: "#24262b" },
    partner: "classic-light",
  },
  {
    id: "classic-light",
    name: "Classic Day",
    tagline: "The original ivory paper and gold.",
    mode: "light",
    emoji: "☀️",
    themeColor: "#faf8f3",
    swatch: { bg: "#faf8f3", panel: "#ffffff", accent: "#c9a24a", grow: "#1f8a52", sky: "#efebe0" },
    partner: "classic-dark",
  },
];

export const LOOK_COOKIE = "mj_look";
export const THEME_COOKIE = "mj_theme";

export function isLook(v: unknown): v is LookId {
  return typeof v === "string" && (LOOK_IDS as readonly string[]).includes(v);
}

export function lookInfo(id: LookId): LookInfo {
  return LOOKS.find((l) => l.id === id) ?? LOOKS[3];
}

/** Picks the look from what's saved: an explicit look id wins, else the old dark/light choice. */
export function resolveLook(look: unknown, mode: unknown): LookId {
  if (isLook(look)) return look;
  return mode === "light" ? "classic-light" : "classic-dark";
}
