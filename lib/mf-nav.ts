/**
 * Latest NAVs and scheme search from AMFI data via the free mfapi.in
 * service (DECISIONS.md, "Mutual Funds redesign"). Server-side only, so
 * the browser's CSP needs no new host. Every call has a short timeout and
 * returns null / [] on any failure: a missing NAV never breaks the page,
 * the fund just keeps its last NAV or typed value.
 */

import { guessCategory } from "./mf-holdings";
import type { MutualFundCategory } from "./db/schema-types";

const BASE = "https://api.mfapi.in/mf";
const TIMEOUT_MS = 6000;

async function getJson(url: string, revalidate: number): Promise<unknown> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, next: { revalidate } });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export interface SchemeHit {
  code: string;
  name: string;
}

export async function searchSchemes(q: string): Promise<SchemeHit[]> {
  const query = q.trim().slice(0, 80);
  if (query.length < 3) return [];
  const data = await getJson(`${BASE}/search?q=${encodeURIComponent(query)}`, 86400);
  if (!Array.isArray(data)) return [];
  return data
    .filter((d): d is { schemeCode: number | string; schemeName: string } => !!d && typeof d === "object" && "schemeCode" in d && "schemeName" in d)
    .map((d) => ({ code: String(d.schemeCode), name: String(d.schemeName) }))
    .sort((a, b) => score(b.name) - score(a.name))
    .slice(0, 25);
}

/** Direct-growth plans first: they are what most people hold today. */
function score(name: string): number {
  const n = name.toLowerCase();
  return (n.includes("direct") ? 2 : 0) + (n.includes("growth") ? 1 : 0) - (n.includes("idcw") || n.includes("dividend") ? 1 : 0);
}

export interface SchemeNav {
  code: string;
  name: string;
  amc: string | null;
  amfiCategory: string | null;
  category: MutualFundCategory;
  plan: "direct" | "regular" | null;
  nav: number;
  /** yyyy-mm-dd */
  navDate: string;
}

export async function latestNav(code: string): Promise<SchemeNav | null> {
  if (!/^\d{3,10}$/.test(code)) return null;
  const data = (await getJson(`${BASE}/${code}/latest`, 3600)) as {
    meta?: { fund_house?: string; scheme_category?: string; scheme_name?: string };
    data?: Array<{ date?: string; nav?: string }>;
  } | null;
  const row = data?.data?.[0];
  const nav = Number(row?.nav);
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(row?.date ?? "");
  if (!data || !row || !Number.isFinite(nav) || nav <= 0 || !m) return null;
  const name = data.meta?.scheme_name ?? "";
  const lower = name.toLowerCase();
  return {
    code,
    name,
    amc: data.meta?.fund_house ?? null,
    amfiCategory: data.meta?.scheme_category ?? null,
    category: guessCategory(data.meta?.scheme_category ?? "", name),
    plan: lower.includes("direct") ? "direct" : lower.includes("regular") ? "regular" : null,
    nav,
    navDate: `${m[3]}-${m[2]}-${m[1]}`,
  };
}
