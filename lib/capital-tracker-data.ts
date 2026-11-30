/**
 * Server-side data assembly for the Capital & Return Tracker page (direct
 * ask, replaces the old monthly US Trading Capital tracker - DECISIONS.md).
 * Mirrors the pattern in lib/breakouts-data.ts / lib/journal-data.ts: this
 * does the DB reads and FIFO matching, the page component just renders.
 *
 * Live prices for open positions are deliberately left to the client via
 * `useQuotes`, the same mechanism Journal/Breakouts use - this module
 * returns positions valued at cost only; the client overlays the live
 * price and unrealized P&L once a quote arrives.
 */

import { computeCashBalance, computeNetContributions, computePositions, type PositionRow } from "./capital-ledger";
import { listCashFlows } from "./db/cash-flows";
import type { CashFlowRow, TradeExecutionRow } from "./db/schema-types";
import { listStrategyTags } from "./db/strategy-tags";
import { listSymbolMappingsForTickers } from "./db/symbol-map";
import { listTradeExecutions } from "./db/trade-executions";
import { matchFifoLots, type ClosedLot, type UnmatchedSell } from "./fifo";

export interface CapitalTrackerPositionRow extends PositionRow {
  providerSymbol: string | null;
}

export interface CapitalTrackerPageData {
  cashFlows: CashFlowRow[];
  executions: TradeExecutionRow[];
  closedLots: ClosedLot[];
  positions: CapitalTrackerPositionRow[];
  unmatchedSells: UnmatchedSell[];
  cashBalance: number;
  netContributions: number;
  strategyTagNames: string[];
}

export async function getCapitalTrackerPageData(userId: string): Promise<CapitalTrackerPageData> {
  const todayIso = new Date().toISOString().slice(0, 10);

  const [cashFlows, executions, strategyTags] = await Promise.all([
    listCashFlows(userId),
    listTradeExecutions(userId),
    listStrategyTags(userId),
  ]);

  const { closedLots, openLots, unmatchedSells } = matchFifoLots(executions);
  const basePositions = computePositions(openLots, new Map(), todayIso);
  const mappings = await listSymbolMappingsForTickers("US", basePositions.map((p) => p.symbol));
  const positions: CapitalTrackerPositionRow[] = basePositions.map((p) => {
    const mapping = mappings.get(p.symbol);
    return { ...p, providerSymbol: mapping?.status === "mapped" ? mapping.yahoo_symbol : null };
  });
  const cashBalance = computeCashBalance(cashFlows, executions);
  const netContributions = computeNetContributions(cashFlows);

  return {
    cashFlows,
    executions,
    closedLots,
    positions,
    unmatchedSells,
    cashBalance,
    netContributions,
    strategyTagNames: strategyTags.map((t) => t.name),
  };
}
