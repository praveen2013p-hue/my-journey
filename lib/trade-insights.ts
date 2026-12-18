import type { ClosedLot } from "./fifo";

export type Tone = "good" | "warn" | "bad";

export interface SetupStat {
  name: string;
  trades: number;
  avgReturnPct: number;
  avgDays: number;
  totalPnl: number;
}

export interface MonthBar {
  month: string; // yyyy-mm
  pnl: number;
  trades: number;
}

export interface TradeInsights {
  trades: number;
  setups: SetupStat[];
  /** Setups with at least MIN_SETUP_TRADES trades, so one lucky trade isn't called a "best setup". */
  bestSetup: SetupStat | null;
  worstSetup: SetupStat | null;
  longestWin: number;
  longestLoss: number;
  currentStreak: number;
  risk: {
    withStop: number;
    avgRiskPct: number | null;
    avgR: number | null;
    /** Share of closed trades that lost more than the planned stop (loss % worse than risk %). */
    overStop: number;
  };
  /** Avg days held: quick (<=7d) vs longer trades, with their avg return - answers "do I hold too long?" */
  hold: { quick: { n: number; avg: number } | null; long: { n: number; avg: number } | null };
  months: MonthBar[];
  bestMonth: MonthBar | null;
  worstMonth: MonthBar | null;
  takeaways: { tone: Tone; text: string }[];
}

export const MIN_SETUP_TRADES = 3;
const UNTAGGED = "No setup tagged";
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const monthName = (m: string) => `${MON[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const r1 = (n: number) => Math.round(n * 10) / 10;

export function buildTradeInsights(
  closedLots: ClosedLot[],
  tagNames: Record<string, string>,
  fmtMoney: (n: number) => string,
): TradeInsights {
  const lots = [...closedLots].sort((a, b) => (a.sellDate < b.sellDate ? -1 : a.sellDate > b.sellDate ? 1 : 0));

  // Setups
  const bySetup = new Map<string, ClosedLot[]>();
  for (const l of lots) {
    const name = (l.strategyTagId && tagNames[l.strategyTagId]) || UNTAGGED;
    bySetup.set(name, [...(bySetup.get(name) ?? []), l]);
  }
  const setups: SetupStat[] = [...bySetup].map(([name, ls]) => ({
    name,
    trades: ls.length,
    avgReturnPct: avg(ls.map((l) => l.pnlPct)) ?? 0,
    avgDays: avg(ls.map((l) => l.holdingDays)) ?? 0,
    totalPnl: ls.reduce((s, l) => s + l.pnlAbs, 0),
  }));
  setups.sort((a, b) => b.totalPnl - a.totalPnl);
  const ranked = setups.filter((s) => s.name !== UNTAGGED && s.trades >= MIN_SETUP_TRADES);
  const byAvg = [...ranked].sort((a, b) => b.avgReturnPct - a.avgReturnPct);
  const bestSetup = byAvg[0] && byAvg[0].avgReturnPct > 0 ? byAvg[0] : null;
  const worstSetup = byAvg.length > 1 && byAvg[byAvg.length - 1].avgReturnPct < 0 ? byAvg[byAvg.length - 1] : null;

  // Streaks
  let longestWin = 0, longestLoss = 0, run = 0;
  for (const l of lots) {
    const sign = Math.sign(l.pnlAbs);
    run = sign !== 0 && Math.sign(run) === sign ? run + sign : sign;
    longestWin = Math.max(longestWin, run);
    longestLoss = Math.max(longestLoss, -run);
  }

  // Risk
  const stopped = lots.filter((l) => l.stopLoss != null && l.stopLoss > 0 && l.stopLoss < l.buyPrice);
  const riskPcts = stopped.map((l) => ((l.buyPrice - (l.stopLoss as number)) / l.buyPrice) * 100);
  const overStop = stopped.filter((l, i) => l.pnlPct < 0 && Math.abs(l.pnlPct) > riskPcts[i] * 1.05).length;
  const rs = lots.map((l) => l.rMultiple).filter((r): r is number => r != null);

  // Hold time
  const quick = lots.filter((l) => l.holdingDays <= 7);
  const long = lots.filter((l) => l.holdingDays > 7);
  const hold = {
    quick: quick.length ? { n: quick.length, avg: avg(quick.map((l) => l.pnlPct)) ?? 0 } : null,
    long: long.length ? { n: long.length, avg: avg(long.map((l) => l.pnlPct)) ?? 0 } : null,
  };

  // Months (last 12 with trades)
  const byMonth = new Map<string, MonthBar>();
  for (const l of lots) {
    const m = l.sellDate.slice(0, 7);
    const b = byMonth.get(m) ?? { month: m, pnl: 0, trades: 0 };
    b.pnl += l.pnlAbs;
    b.trades += 1;
    byMonth.set(m, b);
  }
  const allMonths = [...byMonth.values()].sort((a, b) => (a.month < b.month ? -1 : 1));
  const months = allMonths.slice(-12);
  const bySize = [...allMonths].sort((a, b) => b.pnl - a.pnl);
  const bestMonth = bySize[0] && bySize[0].pnl > 0 ? bySize[0] : null;
  const worstMonth = bySize.length > 1 && bySize[bySize.length - 1].pnl < 0 ? bySize[bySize.length - 1] : null;

  const avgRiskPct = avg(riskPcts);
  const avgR = avg(rs);
  let currentStreak = 0;
  for (let i = lots.length - 1; i >= 0; i--) {
    const sign = Math.sign(lots[i].pnlAbs);
    if (sign === 0) break;
    if (currentStreak === 0 || Math.sign(currentStreak) === sign) currentStreak += sign;
    else break;
  }

  // Plain-language takeaways
  const takeaways: TradeInsights["takeaways"] = [];
  if (lots.length < 5) {
    takeaways.push({ tone: "warn", text: `Only ${lots.length} closed trade${lots.length === 1 ? "" : "s"} so far. These takeaways get more reliable after about 20.` });
  }
  if (bestSetup) takeaways.push({ tone: "good", text: `Your best setup is “${bestSetup.name}”: ${r1(bestSetup.avgReturnPct)}% per trade over ${bestSetup.trades} trades. Do more of this.` });
  if (worstSetup) takeaways.push({ tone: "bad", text: `“${worstSetup.name}” is losing you money (${r1(worstSetup.avgReturnPct)}% per trade over ${worstSetup.trades} trades). Be pickier with it.` });
  if (hold.quick && hold.long && hold.quick.n >= 3 && hold.long.n >= 3) {
    const diff = hold.long.avg - hold.quick.avg;
    if (Math.abs(diff) >= 1) {
      takeaways.push(
        diff > 0
          ? { tone: "good", text: `Trades held over a week earn ${r1(hold.long.avg)}% vs ${r1(hold.quick.avg)}% for quick ones. Patience is paying.` }
          : { tone: "warn", text: `Quick trades (7 days or less) earn ${r1(hold.quick.avg)}% vs ${r1(hold.long.avg)}% when held longer. Check if you hold too long.` },
      );
    }
  }
  if (stopped.length >= 3) {
    if (overStop > 0) takeaways.push({ tone: "bad", text: `${overStop} of ${stopped.length} trades with a stop lost more than the stop allowed. Exit at the stop.` });
    else takeaways.push({ tone: "good", text: `No trade lost more than its planned stop. Good discipline.` });
  } else if (lots.length >= 3) {
    takeaways.push({ tone: "warn", text: `Only ${stopped.length} trade${stopped.length === 1 ? "" : "s"} have a stop-loss saved, so risk per trade can’t be measured well. Add a stop when you log a buy.` });
  }
  if (currentStreak <= -3) takeaways.push({ tone: "bad", text: `You are on a ${-currentStreak}-trade losing streak. Consider smaller size until it turns.` });
  else if (currentStreak >= 3) takeaways.push({ tone: "good", text: `You are on a ${currentStreak}-trade winning streak. Stay disciplined; do not oversize.` });
  if (bestMonth) takeaways.push({ tone: "good", text: `Best month: ${monthName(bestMonth.month)} (${fmtMoney(bestMonth.pnl)}).` });
  if (worstMonth) takeaways.push({ tone: "bad", text: `Weakest month: ${monthName(worstMonth.month)} (${fmtMoney(worstMonth.pnl)}).` });

  return {
    trades: lots.length,
    setups,
    bestSetup,
    worstSetup,
    longestWin,
    longestLoss,
    currentStreak,
    risk: { withStop: stopped.length, avgRiskPct, avgR, overStop },
    hold,
    months,
    bestMonth,
    worstMonth,
    takeaways,
  };
}
