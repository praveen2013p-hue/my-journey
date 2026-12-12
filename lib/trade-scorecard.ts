import type { ClosedLot } from "./fifo";

export interface TradeScorecard {
  trades: number;
  wins: number;
  losses: number;
  /** Simple average of each closed trade's % return. */
  avgReturnPct: number | null;
  /** Average days held across all closed trades. */
  avgHoldDays: number | null;
  avgWinPct: number | null;
  avgLossPct: number | null;
  /** Gross profit / gross loss. null when there are no losing trades. */
  profitFactor: number | null;
  /** Average net P&L per closed trade, in account currency. */
  expectancyAbs: number | null;
  avgHoldWinDays: number | null;
  avgHoldLossDays: number | null;
  best: ClosedLot | null;
  worst: ClosedLot | null;
  /** Positive = current winning streak, negative = losing streak (by sell date). */
  streak: number;
  /** Cumulative realized P&L after each closed trade, oldest first. */
  curve: { date: string; value: number }[];
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/**
 * Swing-trader scorecard from FIFO closed lots - the numbers trading journals
 * (Tradervue, Edgewonk) lead with: average return per trade and days held,
 * average win vs loss, profit factor, expectancy and an equity curve.
 * Realized trades only. Win rate was dropped on request (Dec 2026): Praveen
 * wants "avg % return made in N days" instead.
 */
export function buildTradeScorecard(closedLots: ClosedLot[]): TradeScorecard {
  const lots = [...closedLots].sort((a, b) => (a.sellDate < b.sellDate ? -1 : a.sellDate > b.sellDate ? 1 : 0));
  const winners = lots.filter((l) => l.pnlAbs > 0);
  const losers = lots.filter((l) => l.pnlAbs < 0);
  const grossWin = winners.reduce((s, l) => s + l.pnlAbs, 0);
  const grossLoss = -losers.reduce((s, l) => s + l.pnlAbs, 0);

  let streak = 0;
  for (let i = lots.length - 1; i >= 0; i--) {
    const sign = Math.sign(lots[i].pnlAbs);
    if (sign === 0) break;
    if (streak === 0 || Math.sign(streak) === sign) streak += sign;
    else break;
  }

  let running = 0;
  const curve = lots.map((l) => {
    running += l.pnlAbs;
    return { date: l.sellDate, value: Math.round(running * 100) / 100 };
  });

  const byPnl = [...lots].sort((a, b) => b.pnlAbs - a.pnlAbs);

  return {
    trades: lots.length,
    wins: winners.length,
    losses: losers.length,
    avgReturnPct: avg(lots.map((l) => l.pnlPct)),
    avgHoldDays: avg(lots.map((l) => l.holdingDays)),
    avgWinPct: avg(winners.map((l) => l.pnlPct)),
    avgLossPct: avg(losers.map((l) => l.pnlPct)),
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : null,
    expectancyAbs: avg(lots.map((l) => l.pnlAbs)),
    avgHoldWinDays: avg(winners.map((l) => l.holdingDays)),
    avgHoldLossDays: avg(losers.map((l) => l.holdingDays)),
    best: byPnl[0] && byPnl[0].pnlAbs > 0 ? byPnl[0] : null,
    worst: byPnl.length && byPnl[byPnl.length - 1].pnlAbs < 0 ? byPnl[byPnl.length - 1] : null,
    streak,
    curve,
  };
}
