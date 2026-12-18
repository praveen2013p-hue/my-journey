/**
 * Server-side data assembly for the Capital & Return Tracker page ("US
 * Market Business" - direct ask, replaces the old monthly US Trading
 * Capital tracker - DECISIONS.md). Mirrors the pattern in
 * lib/watchlist-data.ts: this does the DB reads and FIFO matching, the
 * page component just renders.
 *
 * Live prices for open positions are deliberately left to the client via
 * `useQuotes`, the same mechanism Watchlist/Sectors use - this module
 * returns positions valued at cost only; the client overlays the live
 * price and unrealized P&L once a quote arrives.
 */

import {
  computeCashBalance,
  computeMonthlyRealizedPnl,
  computeNetContributions,
  computePositions,
  type PositionRow,
  type YearlyRealizedPnl,
} from "./capital-ledger";
import { listCashFlows } from "./db/cash-flows";
import type { CashFlowRow, Market, TradeExecutionRow } from "./db/schema-types";
import { listStrategyTags } from "./db/strategy-tags";
import { listSymbolMappingsForTickers } from "./db/symbol-map";
import { listTradeExecutions } from "./db/trade-executions";
import { matchFifoLots, type ClosedLot, type OpenLot, type UnmatchedSell } from "./fifo";
import { resolveProviderSymbol } from "./providers";

export interface CapitalTrackerPositionRow extends PositionRow {
  providerSymbol: string | null;
}

export interface CapitalTrackerPageData {
  cashFlows: CashFlowRow[];
  executions: TradeExecutionRow[];
  closedLots: ClosedLot[];
  openLots: OpenLot[];
  positions: CapitalTrackerPositionRow[];
  unmatchedSells: UnmatchedSell[];
  cashBalance: number;
  netContributions: number;
  strategyTagNames: string[];
  /** strategy tag id -> name, for naming setups in the journal insights. */
  strategyTagLabels: Record<string, string>;
  monthlyRealizedPnl: YearlyRealizedPnl[];
}

export async function getCapitalTrackerPageData(userId: string, market: Market): Promise<CapitalTrackerPageData> {
  const todayIso = new Date().toISOString().slice(0, 10);

  const [cashFlows, executions, strategyTags] = await Promise.all([
    listCashFlows(userId, market),
    listTradeExecutions(userId, market),
    listStrategyTags(userId),
  ]);

  const { closedLots, openLots, unmatchedSells } = matchFifoLots(executions);
  const basePositions = computePositions(openLots, new Map(), todayIso);
  const mappings = await listSymbolMappingsForTickers(market, basePositions.map((p) => p.symbol));
  const positions: CapitalTrackerPositionRow[] = basePositions.map((p) => ({
    ...p,
    providerSymbol: resolveProviderSymbol(market, mappings.get(p.symbol)),
  }));
  const cashBalance = computeCashBalance(cashFlows, executions);
  const netContributions = computeNetContributions(cashFlows);
  const monthlyRealizedPnl = computeMonthlyRealizedPnl(closedLots);

  return {
    cashFlows,
    executions,
    closedLots,
    openLots,
    positions,
    unmatchedSells,
    cashBalance,
    netContributions,
    strategyTagNames: strategyTags.map((t) => t.name),
    strategyTagLabels: Object.fromEntries(strategyTags.map((t) => [t.id, t.name])),
    monthlyRealizedPnl,
  };
}
