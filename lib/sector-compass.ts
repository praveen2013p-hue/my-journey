/**
 * Sector compass (Dec 2026): answers "which sectors are strong, which are
 * turning, and which of MY stocks sit in them".
 *
 * Two pure pieces, no I/O:
 *  1. `appSectorsForStock` - links a scanner alert / watchlist stock (which
 *     carries TradingView's own sector name, e.g. "Finance") to this app's
 *     sector-board names (e.g. "Bank", "Private Bank"). Before this, the two
 *     never matched, so no stock ever showed under any sector.
 *  2. `compassQuadrant` - the four-box "relative rotation" idea: is the
 *     sector's RS above zero (stronger than the market) and is it rising?
 */

import { mapTradingViewStockToAppSectors } from "./sector-crosswalk";
import type { Market } from "./db/schema-types";

/**
 * The Pine sector board labels one row "PSE (PSU cos)" while the sector
 * map calls it "PSE", so that row never lined up (seen on the live board,
 * Dec 2026). Board names go through this before they are stored or matched.
 */
const BOARD_NAME_ALIASES: Record<string, string> = {
  "PSE (PSU cos)": "PSE",
};

export function canonicalSectorName(name: string): string {
  const trimmed = name.trim();
  return BOARD_NAME_ALIASES[trimmed] ?? trimmed;
}

export type CompassQuadrant = "leading" | "improving" | "weakening" | "lagging";

export const QUADRANT_ORDER: CompassQuadrant[] = ["leading", "improving", "weakening", "lagging"];

export const QUADRANT_INFO: Record<CompassQuadrant, { label: string; hint: string; tone: "pos" | "warn" | "neg" | "muted" }> = {
  leading: { label: "Leading", hint: "Stronger than the market and still getting stronger. Buy leaders here.", tone: "pos" },
  improving: { label: "Improving", hint: "Still weaker than the market but turning up. Watch for early Stage 2 setups.", tone: "warn" },
  weakening: { label: "Weakening", hint: "Stronger than the market but losing steam. Tighten stops, be picky.", tone: "warn" },
  lagging: { label: "Lagging", hint: "Weaker than the market and falling. Avoid new buys.", tone: "neg" },
};

/**
 * Which box a sector sits in. `momentum` is the 1-week RS change when two
 * weeks of history exist; otherwise the sector board's own "RS rising"
 * flag (rsUp) is used, so the compass works from the very first board.
 * Null when there's no RS at all.
 */
export function compassQuadrant(mrs: number | null, rsChg1w: number | null, rsUp: boolean | null): CompassQuadrant | null {
  if (mrs === null || Number.isNaN(mrs)) return null;
  const rising = rsChg1w !== null && !Number.isNaN(rsChg1w) && rsChg1w !== 0 ? rsChg1w > 0 : rsUp;
  if (rising === null) return mrs >= 0 ? "leading" : "lagging";
  if (mrs >= 0) return rising ? "leading" : "weakening";
  return rising ? "improving" : "lagging";
}

/** Short "why" text for a sector's momentum, shown beside its name. */
export function momentumSource(rsChg1w: number | null, rsUp: boolean | null): "1w" | "board" | null {
  if (rsChg1w !== null && !Number.isNaN(rsChg1w) && rsChg1w !== 0) return "1w";
  if (rsUp !== null) return "board";
  return null;
}

const PSU_BANK_TICKERS = new Set([
  "SBIN",
  "PNB",
  "BANKBARODA",
  "CANBK",
  "UNIONBANK",
  "INDIANB",
  "BANKINDIA",
  "CENTRALBK",
  "IOB",
  "UCOBANK",
  "PSB",
  "MAHABANK",
]);

/** TradingView's sector names come Title Case from alerts ("Process Industries"); the crosswalk keys are sentence case. */
function sentenceCase(s: string): string {
  const t = s.trim().toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const US_TV_TO_APP: Record<string, string> = {
  "technology services": "Technology",
  "electronic technology": "Technology",
  finance: "Financials",
  "health technology": "Health Care",
  "health services": "Health Care",
  "retail trade": "Cons Discretionary",
  "consumer durables": "Cons Discretionary",
  "consumer services": "Cons Discretionary",
  "consumer non-durables": "Cons Staples",
  "producer manufacturing": "Industrials",
  "industrial services": "Industrials",
  transportation: "Industrials",
  "commercial services": "Industrials",
  "distribution services": "Industrials",
  "process industries": "Materials",
  "non-energy minerals": "Materials",
  "energy minerals": "Energy",
  utilities: "Utilities",
  communications: "Comm Services",
};

/**
 * The app sector(s) a stock belongs to. `known` is the set of sector names
 * on the board for that market: a stock whose saved sector is already one
 * of them (hand-entered, or a test row) is used as is. Otherwise the
 * TradingView name is translated - an approximation for browsing, never a
 * claim of official index membership. Returns [] when unknown.
 */
export function appSectorsForStock(
  market: Market,
  tvSector: string | null,
  industry: string | null,
  ticker: string,
  known: Set<string>,
): string[] {
  const sector = tvSector?.trim() ?? "";
  if (!sector) return [];
  if (known.has(sector)) return [sector];

  const description = `${industry ?? ""} ${ticker}`;
  let mapped: string[];
  if (market === "US") {
    const lowerSector = sector.toLowerCase();
    if (lowerSector === "finance" && /real estate|reit/i.test(industry ?? "")) mapped = ["Real Estate"];
    else mapped = US_TV_TO_APP[lowerSector] ? [US_TV_TO_APP[lowerSector]] : [];
  } else {
    const ind = (industry ?? "").toLowerCase();
    // TradingView files HAL/BEL-type stocks under "Electronic technology"
    // (which the crosswalk sends to IT) and auto parts makers under
    // "Producer manufacturing" without a keyword the crosswalk knows.
    if (/aerospace|defen[cs]e/.test(ind)) mapped = ["Defence"];
    else if (/auto parts|motor vehicles|tires|tyres/.test(ind)) mapped = ["Auto"];
    else mapped = mapTradingViewStockToAppSectors(sentenceCase(sector), description);
    // The crosswalk spots PSU banks by company name; alerts only carry the ticker.
    if (PSU_BANK_TICKERS.has(ticker.toUpperCase())) mapped = mapped.map((s) => (s === "Private Bank" ? "PSU Bank" : s));
  }
  return mapped.filter((s) => known.has(s));
}

export interface SectorStock {
  ticker: string;
  exchange: string;
  /** Latest Mansfield RS from its newest scanner alert; null for a watchlist-only stock. */
  mrs: number | null;
  grade: "A" | "B" | "C" | null;
  signal: "breakout" | "pullback" | null;
  /** Week of its newest scanner alert. */
  weekEnding: string | null;
  onWatchlist: boolean;
  fromScanner: boolean;
}

export interface CompassAlertInput {
  ticker: string;
  exchange: string;
  sector: string | null;
  industry: string | null;
  mrs: number | null;
  grade: "A" | "B" | "C";
  signal_type: string;
  week_ending: string;
  created_at: string;
}

export interface CompassWatchInput {
  ticker: string;
  exchange: string;
  sector: string | null;
  industry: string | null;
}

/**
 * Groups the user's scanner stocks (newest alert per ticker) and watchlist
 * stocks under each app sector. Each list is sorted strongest RS first.
 */
export function groupStocksBySector(
  market: Market,
  alerts: CompassAlertInput[],
  watchlist: CompassWatchInput[],
  known: Set<string>,
): Map<string, SectorStock[]> {
  const byTicker = new Map<string, { stock: SectorStock; sector: string | null; industry: string | null }>();

  const newestFirst = [...alerts].sort((a, b) =>
    a.week_ending === b.week_ending ? (a.created_at < b.created_at ? 1 : -1) : a.week_ending < b.week_ending ? 1 : -1,
  );
  for (const a of newestFirst) {
    const key = a.ticker.toUpperCase();
    if (byTicker.has(key)) continue;
    byTicker.set(key, {
      stock: {
        ticker: key,
        exchange: a.exchange,
        mrs: a.mrs === null ? null : Number(a.mrs),
        grade: a.grade,
        signal: a.signal_type === "breakout" || a.signal_type === "pullback" ? a.signal_type : null,
        weekEnding: a.week_ending,
        onWatchlist: false,
        fromScanner: true,
      },
      sector: a.sector,
      industry: a.industry,
    });
  }
  for (const w of watchlist) {
    const key = w.ticker.toUpperCase();
    const existing = byTicker.get(key);
    if (existing) {
      existing.stock.onWatchlist = true;
      if (!existing.sector) existing.sector = w.sector;
      if (!existing.industry) existing.industry = w.industry;
      continue;
    }
    byTicker.set(key, {
      stock: { ticker: key, exchange: w.exchange, mrs: null, grade: null, signal: null, weekEnding: null, onWatchlist: true, fromScanner: false },
      sector: w.sector,
      industry: w.industry,
    });
  }

  const out = new Map<string, SectorStock[]>();
  for (const { stock, sector, industry } of byTicker.values()) {
    for (const appSector of appSectorsForStock(market, sector, industry, stock.ticker, known)) {
      const list = out.get(appSector) ?? [];
      list.push(stock);
      out.set(appSector, list);
    }
  }
  for (const list of out.values()) list.sort((a, b) => (b.mrs ?? -Infinity) - (a.mrs ?? -Infinity));
  return out;
}
