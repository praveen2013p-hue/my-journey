/**
 * Dashboard "Earnings from X Business" cards (direct ask: "remove risk off
 * section and add Earnings from Indian Business, Earning from US business,
 * and show me in XIRR how much i am making from each business annually and
 * in absolute terms"). Reuses the Capital & Return Tracker's own data layer
 * (lib/capital-tracker-data.ts) and math (lib/capital-ledger.ts) - this just
 * re-prices open positions with a live quote server-side, since the
 * Dashboard is a plain server-rendered page with no client-side quote
 * polling (unlike the tracker pages themselves, which use useQuotes).
 */

import { computeXirrForCapitalTracker } from "./capital-ledger";
import { getCapitalTrackerPageData } from "./capital-tracker-data";
import type { Market } from "./db/schema-types";
import { getCachedQuotes } from "./quotes-cache";

export interface BusinessEarnings {
  equity: number;
  netContributions: number;
  totalPnl: number;
  xirrPct: number | null;
  /** Open positions: how many, and the live move on them (added Dec 2026 for the money brief). */
  openCount: number;
  /** Open P&L before charges: live value - cost, over positions that have a live price. Null when none are priced. */
  openPnl: number | null;
  openPnlPct: number | null;
  /** Today's move on open positions: (price - previous close) x qty. Null when no quote has a previous close. */
  dayChange: number | null;
}

export async function getBusinessEarnings(userId: string, market: Market): Promise<BusinessEarnings> {
  const data = await getCapitalTrackerPageData(userId, market);

  const knownSymbols = data.positions
    .map((p) => p.providerSymbol)
    .filter((s): s is string => s !== null);
  const quotes = await getCachedQuotes(market, knownSymbols);

  let openPnl = 0;
  let openCost = 0;
  let priced = 0;
  let dayChange = 0;
  let dayPriced = 0;
  for (const p of data.positions) {
    const q = p.providerSymbol ? quotes.get(p.providerSymbol) : undefined;
    if (!q || !(q.price > 0)) continue;
    priced++;
    openPnl += q.price * p.qty - p.costBasis;
    openCost += p.costBasis;
    if (q.previousClose && q.previousClose > 0) {
      dayChange += (q.price - q.previousClose) * p.qty;
      dayPriced++;
    }
  }

  const positionsValue = data.positions.reduce((sum, p) => {
    const live = p.providerSymbol ? (quotes.get(p.providerSymbol)?.price ?? null) : null;
    const marketValue = live !== null ? live * p.qty : p.costBasis;
    return sum + marketValue;
  }, 0);

  const equity = data.cashBalance + positionsValue;
  const totalPnl = equity - data.netContributions;
  const todayIso = new Date().toISOString().slice(0, 10);
  const xirrPct = computeXirrForCapitalTracker(data.cashFlows, equity, todayIso);

  return {
    equity,
    netContributions: data.netContributions,
    totalPnl,
    xirrPct,
    openCount: data.positions.length,
    openPnl: priced > 0 ? openPnl : null,
    openPnlPct: priced > 0 && openCost > 0 ? (openPnl / openCost) * 100 : null,
    dayChange: dayPriced > 0 ? dayChange : null,
  };
}
