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
}

export async function getBusinessEarnings(userId: string, market: Market): Promise<BusinessEarnings> {
  const data = await getCapitalTrackerPageData(userId, market);

  const knownSymbols = data.positions
    .map((p) => p.providerSymbol)
    .filter((s): s is string => s !== null);
  const quotes = await getCachedQuotes(market, knownSymbols);

  const positionsValue = data.positions.reduce((sum, p) => {
    const live = p.providerSymbol ? (quotes.get(p.providerSymbol)?.price ?? null) : null;
    const marketValue = live !== null ? live * p.qty : p.costBasis;
    return sum + marketValue;
  }, 0);

  const equity = data.cashBalance + positionsValue;
  const totalPnl = equity - data.netContributions;
  const todayIso = new Date().toISOString().slice(0, 10);
  const xirrPct = computeXirrForCapitalTracker(data.cashFlows, equity, todayIso);

  return { equity, netContributions: data.netContributions, totalPnl, xirrPct };
}
