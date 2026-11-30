/**
 * FIFO lot matching for the Capital & Return Tracker (direct ask). Pure
 * math, no I/O: given every buy/sell execution for a user (any mix of
 * symbols), matches each sell against the oldest still-open buy lot(s)
 * first, producing closed lots (realized P&L, holding days, R-multiple)
 * and the open lots left over. Never stores the match - a trade can be
 * amended and this just re-derives the whole picture from scratch.
 *
 * Money stays in plain JS numbers (dollars), same convention as the rest
 * of this codebase (lib/trade-stats.ts, lib/xirr.ts, lib/us-trading-capital-stats.ts) -
 * Postgres's `numeric` columns are exact regardless, and every computed
 * money value here is rounded to the cent at its output boundary via
 * `roundCents`, so float drift never becomes visible.
 */

import type { TradeExecutionRow } from "./db/schema-types";
import { daysBetween } from "./trade-stats";

function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Below this, a remaining qty/sell is treated as fully consumed - guards against float residue (e.g. 0.1 - 0.1 share lots leaving 1e-16) instead of leaving a lot "open" forever or a complete sell flagged as unmatched. */
const QTY_EPSILON = 1e-9;

/** Buy-side only - mirrors lib/trade-stats.ts's rMultiple, self-contained here since fifo.ts has no TradeRow to depend on. */
function rMultiple(buyPrice: number, stopLoss: number | null, sellPrice: number): number | null {
  if (stopLoss === null) return null;
  const riskPerShare = buyPrice - stopLoss;
  if (riskPerShare <= 0) return null;
  return (sellPrice - buyPrice) / riskPerShare;
}

export interface ClosedLot {
  buyExecutionId: string;
  sellExecutionId: string;
  symbol: string;
  buyDate: string;
  sellDate: string;
  qty: number;
  buyPrice: number;
  sellPrice: number;
  /** Buy-side + sell-side fees allocated to this lot (proportional to qty matched). */
  fees: number;
  /** Net of fees. */
  pnlAbs: number;
  /** Return on cost basis (buyPrice * qty), net of fees. */
  pnlPct: number;
  holdingDays: number;
  rMultiple: number | null;
  strategyTagId: string | null;
  stopLoss: number | null;
  alertId: string | null;
}

export interface OpenLot {
  buyExecutionId: string;
  symbol: string;
  buyDate: string;
  /** Qty still held (the original buy minus whatever's been sold off it). */
  qty: number;
  buyPrice: number;
  /** Fee allocated to the still-open portion only. */
  fees: number;
  strategyTagId: string | null;
  stopLoss: number | null;
  alertId: string | null;
}

/**
 * A sell with no (or not enough) open buy lot to match against - selling
 * more than you hold, a data-entry error. Reported instead of thrown, so
 * one bad row doesn't take down the whole page; `qty` is the portion that
 * had nothing left to match.
 */
export interface UnmatchedSell {
  sellExecutionId: string;
  symbol: string;
  date: string;
  qty: number;
}

export interface FifoResult {
  closedLots: ClosedLot[];
  openLots: OpenLot[];
  unmatchedSells: UnmatchedSell[];
}

interface OpenLotInternal {
  buyExecutionId: string;
  symbol: string;
  buyDate: string;
  originalQty: number;
  remainingQty: number;
  buyPrice: number;
  originalFees: number;
  strategyTagId: string | null;
  stopLoss: number | null;
  alertId: string | null;
}

/** Buys before sells on the same date, so a same-day buy is available to match a same-day sell; created_at as the final tiebreak. */
function sortExecutions(executions: TradeExecutionRow[]): TradeExecutionRow[] {
  return [...executions].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.side !== b.side) return a.side === "buy" ? -1 : 1;
    return a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0;
  });
}

export function matchFifoLots(executions: TradeExecutionRow[]): FifoResult {
  const sorted = sortExecutions(executions);
  const openBySymbol = new Map<string, OpenLotInternal[]>();
  const closedLots: ClosedLot[] = [];
  const unmatchedSells: UnmatchedSell[] = [];

  for (const exec of sorted) {
    const queue = openBySymbol.get(exec.symbol) ?? [];

    if (exec.side === "buy") {
      queue.push({
        buyExecutionId: exec.id,
        symbol: exec.symbol,
        buyDate: exec.date,
        originalQty: exec.qty,
        remainingQty: exec.qty,
        buyPrice: exec.price,
        originalFees: exec.fees,
        strategyTagId: exec.strategy_tag_id,
        stopLoss: exec.stop_loss,
        alertId: exec.alert_id,
      });
      openBySymbol.set(exec.symbol, queue);
      continue;
    }

    // side === "sell"
    let remainingSellQty = exec.qty;
    const sellFeePerShare = exec.qty > 0 ? exec.fees / exec.qty : 0;

    while (remainingSellQty > 0 && queue.length > 0) {
      const lot = queue[0];
      const matchedQty = Math.min(remainingSellQty, lot.remainingQty);
      const buyFeePerShare = lot.originalQty > 0 ? lot.originalFees / lot.originalQty : 0;
      const allocatedFees = (buyFeePerShare + sellFeePerShare) * matchedQty;
      const pnlAbs = (exec.price - lot.buyPrice) * matchedQty - allocatedFees;
      const costBasis = lot.buyPrice * matchedQty;

      closedLots.push({
        buyExecutionId: lot.buyExecutionId,
        sellExecutionId: exec.id,
        symbol: exec.symbol,
        buyDate: lot.buyDate,
        sellDate: exec.date,
        qty: matchedQty,
        buyPrice: lot.buyPrice,
        sellPrice: exec.price,
        fees: roundCents(allocatedFees),
        pnlAbs: roundCents(pnlAbs),
        pnlPct: costBasis > 0 ? Math.round((pnlAbs / costBasis) * 10000) / 100 : 0,
        holdingDays: daysBetween(lot.buyDate, exec.date),
        rMultiple: rMultiple(lot.buyPrice, lot.stopLoss, exec.price),
        strategyTagId: lot.strategyTagId,
        stopLoss: lot.stopLoss,
        alertId: lot.alertId,
      });

      lot.remainingQty -= matchedQty;
      remainingSellQty -= matchedQty;
      if (lot.remainingQty <= QTY_EPSILON) {
        lot.remainingQty = 0;
        queue.shift();
      }
    }

    if (remainingSellQty > QTY_EPSILON) {
      unmatchedSells.push({ sellExecutionId: exec.id, symbol: exec.symbol, date: exec.date, qty: remainingSellQty });
    }
  }

  const openLots: OpenLot[] = [];
  for (const queue of openBySymbol.values()) {
    for (const lot of queue) {
      const feePerShare = lot.originalQty > 0 ? lot.originalFees / lot.originalQty : 0;
      openLots.push({
        buyExecutionId: lot.buyExecutionId,
        symbol: lot.symbol,
        buyDate: lot.buyDate,
        qty: lot.remainingQty,
        buyPrice: lot.buyPrice,
        fees: roundCents(feePerShare * lot.remainingQty),
        strategyTagId: lot.strategyTagId,
        stopLoss: lot.stopLoss,
        alertId: lot.alertId,
      });
    }
  }
  // Oldest lot first within each symbol, symbols in the order first seen - a
  // stable, deterministic order for callers to sort further if they want.
  openLots.sort((a, b) => (a.buyDate < b.buyDate ? -1 : a.buyDate > b.buyDate ? 1 : 0));

  return { closedLots, openLots, unmatchedSells };
}
