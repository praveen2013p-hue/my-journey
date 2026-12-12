/**
 * Cash and position derivation for the Capital & Return Tracker (direct
 * ask). Pure math: cash is never stored, only ever derived from the
 * ledger (`cash_flows` + `trade_executions`), and positions are FIFO's
 * open lots (lib/fifo.ts) aggregated one row per symbol with a live price.
 */

import type { CashFlowRow, TradeExecutionRow } from "./db/schema-types";
import type { ClosedLot, OpenLot, UnmatchedSell } from "./fifo";
import { daysBetween } from "./trade-stats";
import { computeXirr, daysSinceEpoch } from "./xirr";

function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Cash = deposits - withdrawals + dividends - buys - fees + sells (direct ask). */
export function computeCashBalance(cashFlows: CashFlowRow[], executions: TradeExecutionRow[]): number {
  let cash = 0;
  for (const cf of cashFlows) {
    if (cf.type === "deposit" || cf.type === "dividend") cash += cf.amount;
    else cash -= cf.amount; // withdrawal, fee_other
  }
  for (const exec of executions) {
    const gross = exec.qty * exec.price;
    if (exec.side === "buy") cash -= gross + exec.fees;
    else cash += gross - exec.fees;
  }
  return roundCents(cash);
}

/**
 * True if adding this buy would take cash negative - a warning, never a
 * block (direct ask: "Warn (do not block) if a buy would make cash
 * negative"). The caller decides what to do with the warning.
 */
export function wouldCashGoNegative(
  currentCash: number,
  buyQty: number,
  buyPrice: number,
  fees: number,
): boolean {
  return roundCents(currentCash - (buyQty * buyPrice + fees)) < 0;
}

export interface PositionRow {
  symbol: string;
  qty: number;
  avgCost: number;
  costBasis: number;
  /** Earliest buy date among this symbol's open lots - "days held" counts from here. */
  oldestBuyDate: string;
  daysHeld: number;
  currentPrice: number | null;
  marketValue: number | null;
  unrealizedPnlAbs: number | null;
  unrealizedPnlPct: number | null;
}

/** Aggregates FIFO's per-lot open lots into one row per symbol (BRIEF: "avg cost", singular per position), priced from `priceBySymbol` when available. */
export function computePositions(
  openLots: OpenLot[],
  priceBySymbol: Map<string, number>,
  todayIso: string,
): PositionRow[] {
  const bySymbol = new Map<string, OpenLot[]>();
  for (const lot of openLots) {
    const list = bySymbol.get(lot.symbol) ?? [];
    list.push(lot);
    bySymbol.set(lot.symbol, list);
  }

  const rows: PositionRow[] = [];
  for (const [symbol, lots] of bySymbol) {
    const qty = lots.reduce((sum, l) => sum + l.qty, 0);
    const costBasis = lots.reduce((sum, l) => sum + l.qty * l.buyPrice, 0);
    const avgCost = qty > 0 ? costBasis / qty : 0;
    const oldestBuyDate = lots.reduce((min, l) => (l.buyDate < min ? l.buyDate : min), lots[0].buyDate);
    const currentPrice = priceBySymbol.get(symbol) ?? null;
    const marketValue = currentPrice !== null ? currentPrice * qty : null;
    const unrealizedPnlAbs = marketValue !== null ? roundCents(marketValue - costBasis) : null;
    const unrealizedPnlPct =
      unrealizedPnlAbs !== null && costBasis > 0 ? Math.round((unrealizedPnlAbs / costBasis) * 10000) / 100 : null;

    rows.push({
      symbol,
      qty,
      avgCost: roundCents(avgCost),
      costBasis: roundCents(costBasis),
      oldestBuyDate,
      daysHeld: daysBetween(oldestBuyDate, todayIso),
      currentPrice,
      marketValue: marketValue !== null ? roundCents(marketValue) : null,
      unrealizedPnlAbs,
      unrealizedPnlPct,
    });
  }

  return rows.sort((a, b) => a.symbol.localeCompare(b.symbol));
}

/** Equity = cash + positions value, pricing an unpriced position at cost (never pretending it's worth 0 or crashing for want of a quote). */
export function computeEquity(cashBalance: number, positions: PositionRow[]): number {
  const positionsValue = positions.reduce((sum, p) => sum + (p.marketValue ?? p.costBasis), 0);
  return roundCents(cashBalance + positionsValue);
}

/** Net contributions = deposits - withdrawals (dividends/fees excluded - direct ask's "simple return" formula). */
export function computeNetContributions(cashFlows: CashFlowRow[]): number {
  let net = 0;
  for (const cf of cashFlows) {
    if (cf.type === "deposit") net += cf.amount;
    else if (cf.type === "withdrawal") net -= cf.amount;
  }
  return roundCents(net);
}

/**
 * Annualized return across every deposit/withdrawal, each dated, plus
 * today's equity as the terminal value (direct ask: deposits land on
 * different dates, so a plain % on money in vs money out is wrong -
 * same XIRR mechanics already used for Mutual Funds/NPS/the old US
 * Trading Capital tracker, via lib/xirr.ts's tested bisection solver).
 * Dividend/fee_other rows are excluded - they're not money moving to/
 * from the investor's own pocket, they already show up via equity.
 * Null when there isn't yet at least one contribution to solve a rate
 * from (same cases lib/xirr.ts's computeXirr documents).
 */
export function computeXirrForCapitalTracker(
  cashFlows: CashFlowRow[],
  currentEquity: number,
  todayIso: string,
): number | null {
  const contributionFlows = cashFlows
    .filter((cf) => cf.type === "deposit" || cf.type === "withdrawal")
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((cf) => ({
      days: daysSinceEpoch(cf.date),
      amount: cf.type === "deposit" ? -cf.amount : cf.amount,
    }));

  if (contributionFlows.length === 0) return null;

  const rate = computeXirr([...contributionFlows, { days: daysSinceEpoch(todayIso), amount: currentEquity }]);
  return rate !== null ? rate * 100 : null;
}

export interface MonthlyRealizedPnl {
  /** "yyyy-mm" */
  month: string;
  pnlAbs: number;
  closedTrades: number;
  /** Sum of buyPrice*qty across that month's closed lots - the capital actually tied up in those trades. */
  deployedCapital: number;
  /** pnlAbs / deployedCapital, as a percent - null when deployedCapital is 0 (shouldn't happen with any closed trade, but avoids a 0/0). */
  returnPct: number | null;
}

export interface YearlyRealizedPnl {
  year: string;
  /** Ascending, Jan -> Dec. */
  months: MonthlyRealizedPnl[];
  yearTotal: number;
  yearDeployedCapital: number;
  yearReturnPct: number | null;
}

/**
 * Booked (realized) P&L grouped by the month/year a position was sold -
 * direct ask: "see month wise how much profit I have made and in which
 * year", plus "i am not able to see how much % return i made on the
 * deployed capital for that month." This is realized profit only (from
 * closed lots' sellDate), not a month-end mark-to-market of still-open
 * positions - the app doesn't keep historical daily prices to value a
 * position as of a past month's close (that's `daily_snapshots`,
 * schema-only until a future phase), so faking that number would be worse
 * than not showing it. "Deployed capital" is the buy-side cost basis of
 * that month's closed lots (buyPrice*qty, same basis FIFO's own per-lot
 * pnlPct uses) - the return is on the capital actually tied up in those
 * specific trades, not on the account's whole equity.
 */
export function computeMonthlyRealizedPnl(closedLots: ClosedLot[]): YearlyRealizedPnl[] {
  const byMonth = new Map<string, { pnlAbs: number; closedTrades: number; deployedCapital: number }>();
  for (const lot of closedLots) {
    const month = lot.sellDate.slice(0, 7);
    const agg = byMonth.get(month) ?? { pnlAbs: 0, closedTrades: 0, deployedCapital: 0 };
    agg.pnlAbs += lot.pnlAbs;
    agg.closedTrades += 1;
    agg.deployedCapital += lot.buyPrice * lot.qty;
    byMonth.set(month, agg);
  }

  const monthsByYear = new Map<string, MonthlyRealizedPnl[]>();
  for (const [month, agg] of byMonth) {
    const year = month.slice(0, 4);
    const months = monthsByYear.get(year) ?? [];
    months.push({
      month,
      pnlAbs: roundCents(agg.pnlAbs),
      closedTrades: agg.closedTrades,
      deployedCapital: roundCents(agg.deployedCapital),
      returnPct: agg.deployedCapital > 0 ? Math.round((agg.pnlAbs / agg.deployedCapital) * 10000) / 100 : null,
    });
    monthsByYear.set(year, months);
  }

  const years: YearlyRealizedPnl[] = [];
  for (const [year, months] of monthsByYear) {
    months.sort((a, b) => (a.month < b.month ? -1 : 1));
    const yearTotal = roundCents(months.reduce((sum, m) => sum + m.pnlAbs, 0));
    const yearDeployedCapital = roundCents(months.reduce((sum, m) => sum + m.deployedCapital, 0));
    years.push({
      year,
      months,
      yearTotal,
      yearDeployedCapital,
      yearReturnPct: yearDeployedCapital > 0 ? Math.round((yearTotal / yearDeployedCapital) * 10000) / 100 : null,
    });
  }
  years.sort((a, b) => (a.year < b.year ? 1 : -1)); // most recent year first, matching the dashboard convention elsewhere

  return years;
}

export type TradeLogRow =
  | { kind: "completed"; closedLot: ClosedLot }
  | { kind: "open"; execution: TradeExecutionRow; remainingQty: number }
  | { kind: "unmatched_sell"; execution: TradeExecutionRow; unmatchedQty: number };

/**
 * Builds the Trades log's rows (direct ask: "if i log the sell trade on
 * the same trade on which i have bought... there should not be a separate
 * entry for the sell rather it should be like trade Completed and then
 * show return made in ... days"). A buy that's fully sold off disappears
 * as its own row and surfaces only as one or more "completed" rows (one
 * per matched sell, from FIFO's closedLots) - a buy still holding any
 * open quantity keeps its own row (as before), since there's nothing to
 * summarize yet. A sell is only ever shown on its own when part of it
 * couldn't be matched to any buy (oversold) - that's a data problem to
 * flag, not ordinary closed-trade history.
 */
export function buildTradeLog(
  executions: TradeExecutionRow[],
  closedLots: ClosedLot[],
  openLots: OpenLot[],
  unmatchedSells: UnmatchedSell[],
): TradeLogRow[] {
  const openQtyByBuyExecutionId = new Map(openLots.map((l) => [l.buyExecutionId, l.qty]));
  const unmatchedQtyBySellExecutionId = new Map(unmatchedSells.map((u) => [u.sellExecutionId, u.qty]));

  const rows: TradeLogRow[] = closedLots.map((closedLot) => ({ kind: "completed", closedLot }));

  for (const execution of executions) {
    if (execution.side === "buy") {
      const remainingQty = openQtyByBuyExecutionId.get(execution.id);
      if (remainingQty !== undefined && remainingQty > 0) {
        rows.push({ kind: "open", execution, remainingQty });
      }
    } else {
      const unmatchedQty = unmatchedQtyBySellExecutionId.get(execution.id);
      if (unmatchedQty !== undefined && unmatchedQty > 0) {
        rows.push({ kind: "unmatched_sell", execution, unmatchedQty });
      }
    }
  }

  function rowDate(row: TradeLogRow): string {
    return row.kind === "completed" ? row.closedLot.sellDate : row.execution.date;
  }
  return rows.sort((a, b) => (rowDate(a) < rowDate(b) ? 1 : rowDate(a) > rowDate(b) ? -1 : 0));
}

export interface TradeLogTabs {
  open: Array<Extract<TradeLogRow, { kind: "open" }>>;
  completed: Array<Extract<TradeLogRow, { kind: "completed" }>>;
  unmatched: Array<Extract<TradeLogRow, { kind: "unmatched_sell" }>>;
  openSummary: { positions: number; symbols: number; invested: number };
  /** avgReturnPct = simple average of each completed trade's % return; avgDays = average days held. */
  completedSummary: { trades: number; realisedPnl: number; avgReturnPct: number | null; avgDays: number | null };
}

/**
 * Splits the Trades log into its tabs (direct ask: "separate tab to see
 * completed trade and not closed position trade"). Open = buys with quantity
 * still held (FIFO remainder, so a part-sold buy is in Open for what's left
 * and in Completed for what was sold); Completed = closed FIFO lots. Totals
 * here use the same closed lots as the Capital overview's realised P&L.
 */
export function splitTradeLog(rows: TradeLogRow[]): TradeLogTabs {
  const open: TradeLogTabs["open"] = [];
  const completed: TradeLogTabs["completed"] = [];
  const unmatched: TradeLogTabs["unmatched"] = [];
  for (const row of rows) {
    if (row.kind === "open") open.push(row);
    else if (row.kind === "completed") completed.push(row);
    else unmatched.push(row);
  }
  const invested = open.reduce((s, r) => s + r.remainingQty * r.execution.price, 0);
  const realisedPnl = completed.reduce((s, r) => s + r.closedLot.pnlAbs, 0);
  const totalPct = completed.reduce((s, r) => s + r.closedLot.pnlPct, 0);
  const totalDays = completed.reduce((s, r) => s + r.closedLot.holdingDays, 0);
  return {
    open,
    completed,
    unmatched,
    openSummary: {
      positions: open.length,
      symbols: new Set(open.map((r) => r.execution.symbol)).size,
      invested: Math.round(invested * 100) / 100,
    },
    completedSummary: {
      trades: completed.length,
      realisedPnl: Math.round(realisedPnl * 100) / 100,
      avgReturnPct: completed.length ? Math.round((totalPct / completed.length) * 100) / 100 : null,
      avgDays: completed.length ? Math.round(totalDays / completed.length) : null,
    },
  };
}
