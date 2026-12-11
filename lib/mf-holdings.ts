/**
 * "Invested funds" helpers (DECISIONS.md, "Mutual Funds redesign"):
 * category labels, how each category is taxed, a holding's value, the
 * portfolio summary, and the input check shared by the API routes.
 */

import type { MutualFundCategory, MutualFundHoldingRow } from "./db/schema-types";
import type { HoldingInput } from "./db/mutual-fund-holdings";
import type { TaxClass, TaxMix } from "./mf-swp";

export const CATEGORY_META: Record<MutualFundCategory, { label: string; tax: TaxClass; color: string; emoji: string }> = {
  equity: { label: "Equity (flexi, large, mid, small)", tax: "equity", color: "#5fae69", emoji: "📈" },
  elss: { label: "ELSS (tax saver)", tax: "equity", color: "#3f8f7a", emoji: "🧾" },
  index: { label: "Index fund / ETF", tax: "equity", color: "#7cc4a0", emoji: "🧭" },
  hybrid_equity: { label: "Hybrid, equity-taxed (aggressive, BAF, arbitrage)", tax: "equity", color: "#c9a24a", emoji: "⚖️" },
  hybrid_debt: { label: "Hybrid, debt-heavy (conservative)", tax: "debt", color: "#b98a5a", emoji: "🪙" },
  debt: { label: "Debt", tax: "debt", color: "#6c8ec9", emoji: "🏦" },
  liquid: { label: "Liquid / money market", tax: "debt", color: "#8fb3e0", emoji: "💧" },
  international: { label: "International / FoF", tax: "other", color: "#a77bd1", emoji: "🌍" },
  gold: { label: "Gold / silver", tax: "other", color: "#e3c173", emoji: "🥇" },
  other: { label: "Other", tax: "other", color: "#a3a39e", emoji: "🧺" },
};

export const CATEGORIES = Object.keys(CATEGORY_META) as MutualFundCategory[];

export const TAX_CLASS_LABEL: Record<TaxClass, string> = {
  equity: "Equity tax: 20% short, 12.5% long (after 1 yr, ₹1.25 L free)",
  debt: "Slab rate, any holding period",
  other: "Slab if ≤ 2 yrs, 12.5% after 2 yrs",
};

/** Today's value of a holding: units x latest NAV, else the value typed by hand, else money in. */
export function holdingValue(h: Pick<MutualFundHoldingRow, "units" | "nav" | "current_value" | "invested_amount" | "status">): number {
  if (h.status === "redeemed") return 0;
  if (h.units !== null && h.nav !== null && h.units > 0 && h.nav > 0) return h.units * h.nav;
  if (h.current_value !== null) return h.current_value;
  return h.invested_amount;
}

export interface HoldingsSummary {
  count: number;
  active: number;
  invested: number;
  value: number;
  gain: number;
  gainPct: number | null;
  monthlySip: number;
  /** Share of value by tax class (all equity when there are no funds). */
  mix: TaxMix;
  hasMix: boolean;
  byCategory: Array<{ category: MutualFundCategory; value: number; pct: number }>;
  byAmc: Array<{ amc: string; value: number; pct: number }>;
  regularCount: number;
  /** Oldest NAV date across funds with a scheme code, yyyy-mm-dd. */
  oldestNav: string | null;
}

export function summariseHoldings(rows: MutualFundHoldingRow[]): HoldingsSummary {
  const live = rows.filter((h) => h.status !== "redeemed");
  const value = live.reduce((s, h) => s + holdingValue(h), 0);
  const invested = live.reduce((s, h) => s + h.invested_amount, 0);
  const monthlySip = rows.filter((h) => h.status === "active").reduce((s, h) => s + h.sip_amount, 0);
  const mixRaw: TaxMix = { equity: 0, debt: 0, other: 0 };
  const cat = new Map<MutualFundCategory, number>();
  const amc = new Map<string, number>();
  for (const h of live) {
    const v = holdingValue(h);
    mixRaw[CATEGORY_META[h.category].tax] += v;
    cat.set(h.category, (cat.get(h.category) ?? 0) + v);
    const a = (h.amc ?? "").trim() || "Not set";
    amc.set(a, (amc.get(a) ?? 0) + v);
  }
  const pct = (v: number) => (value > 0 ? (v / value) * 100 : 0);
  const navDates = live.filter((h) => h.scheme_code && h.nav_date).map((h) => h.nav_date as string).sort();
  return {
    count: rows.length,
    active: rows.filter((h) => h.status === "active").length,
    invested,
    value,
    gain: value - invested,
    gainPct: invested > 0 ? ((value - invested) / invested) * 100 : null,
    monthlySip,
    mix: value > 0 ? { equity: mixRaw.equity / value, debt: mixRaw.debt / value, other: mixRaw.other / value } : { equity: 1, debt: 0, other: 0 },
    hasMix: value > 0,
    byCategory: [...cat.entries()].map(([category, v]) => ({ category, value: v, pct: pct(v) })).sort((a, b) => b.value - a.value),
    byAmc: [...amc.entries()].map(([a, v]) => ({ amc: a, value: v, pct: pct(v) })).sort((a, b) => b.value - a.value),
    regularCount: live.filter((h) => h.plan === "regular").length,
    oldestNav: navDates[0] ?? null,
  };
}

/** Best guess of our category from AMFI's scheme_category text ("Equity Scheme - Flexi Cap Fund"). */
export function guessCategory(amfiCategory: string, name = ""): MutualFundCategory {
  const c = `${amfiCategory} ${name}`.toLowerCase();
  if (/elss|tax saver/.test(c)) return "elss";
  if (/fof|fund of fund|overseas|international|global|nasdaq|us equity/.test(c)) return /gold|silver/.test(c) ? "gold" : "international";
  if (/gold|silver/.test(c)) return "gold";
  if (/index|etf/.test(c)) return "index";
  if (/liquid|overnight|money market/.test(c)) return "liquid";
  if (/conservative hybrid/.test(c)) return "hybrid_debt";
  if (/hybrid|arbitrage|balanced advantage|dynamic asset|multi asset|equity savings/.test(c)) return "hybrid_equity";
  if (/debt|bond|gilt|duration|credit|banking and psu|floater|corporate/.test(c)) return "debt";
  if (/equity|cap|value|contra|focused|dividend yield|sector|thematic/.test(c)) return "equity";
  return "other";
}

type ParseResult = { ok: true; value: Partial<HoldingInput> } | { ok: false; error: string };

/**
 * Validates a create/update body. `partial` lets PATCH send only some fields.
 * Numbers may arrive as strings; empty strings mean null.
 */
export function parseHoldingInput(body: unknown, partial: boolean): ParseResult {
  if (!body || typeof body !== "object") return { ok: false, error: "invalid_body" };
  const b = body as Record<string, unknown>;
  const out: Partial<HoldingInput> = {};
  const has = (k: string) => b[k] !== undefined;
  const text = (k: string, max = 200) => {
    const v = b[k];
    if (v === null || v === undefined || v === "") return null;
    if (typeof v !== "string") return undefined;
    const t = v.trim();
    return t ? t.slice(0, max) : null;
  };
  const num = (k: string): number | null | undefined => {
    const v = b[k];
    if (v === null || v === undefined || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : undefined;
  };
  const date = (k: string): string | null | undefined => {
    const v = b[k];
    if (v === null || v === undefined || v === "") return null;
    return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
  };

  if (has("scheme_name") || !partial) {
    const name = text("scheme_name");
    if (!name) return { ok: false, error: "scheme_name_required" };
    out.scheme_name = name;
  }
  if (has("scheme_code")) {
    const code = text("scheme_code", 20);
    if (code === undefined || (code !== null && !/^\d{3,10}$/.test(code))) return { ok: false, error: "invalid_scheme_code" };
    out.scheme_code = code;
  }
  if (has("amc")) {
    const v = text("amc");
    if (v === undefined) return { ok: false, error: "invalid_amc" };
    out.amc = v;
  }
  if (has("category") || !partial) {
    const v = b.category ?? "equity";
    if (typeof v !== "string" || !(v in CATEGORY_META)) return { ok: false, error: "invalid_category" };
    out.category = v as MutualFundCategory;
  }
  if (has("plan")) {
    const v = b.plan;
    if (v !== null && v !== "" && v !== "direct" && v !== "regular") return { ok: false, error: "invalid_plan" };
    out.plan = v === "" ? null : (v as "direct" | "regular" | null);
  }
  if (has("status") || !partial) {
    const v = b.status ?? "active";
    if (v !== "active" && v !== "paused" && v !== "redeemed") return { ok: false, error: "invalid_status" };
    out.status = v;
  }
  for (const k of ["sip_amount", "invested_amount"] as const) {
    if (has(k) || !partial) {
      const v = num(k);
      if (v === undefined) return { ok: false, error: `invalid_${k}` };
      out[k] = v ?? 0;
    }
  }
  for (const k of ["units", "current_value", "nav"] as const) {
    if (has(k) || !partial) {
      const v = num(k);
      if (v === undefined) return { ok: false, error: `invalid_${k}` };
      out[k] = v;
    }
  }
  if (has("sip_day") || !partial) {
    const v = num("sip_day");
    if (v === undefined || (v !== null && (!Number.isInteger(v) || v < 1 || v > 31))) return { ok: false, error: "invalid_sip_day" };
    out.sip_day = v;
  }
  for (const k of ["started_on", "nav_date"] as const) {
    if (has(k) || !partial) {
      const v = date(k);
      if (v === undefined) return { ok: false, error: `invalid_${k}` };
      out[k] = v;
    }
  }
  if (has("notes") || !partial) {
    const v = text("notes", 1000);
    if (v === undefined) return { ok: false, error: "invalid_notes" };
    out.notes = v;
  }
  if (!partial) {
    out.scheme_code ??= null;
    out.amc ??= null;
    out.plan ??= null;
  }
  return { ok: true, value: out };
}
