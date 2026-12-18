/**
 * Yearly (Indian financial year, 1 Apr - 31 Mar) capital-gains summary from
 * the trade log and mutual-fund withdrawals. An ESTIMATE to help you talk
 * to your CA, not tax advice.
 *
 * Rules used (listed equity / equity funds, Budget 2024 onwards, unchanged
 * by Budget 2026): short-term (held up to 12 months) 20%, long-term 12.5%
 * on gains above Rs 1.25 lakh in the year, plus 4% cess. A short-term loss
 * can be set off against long-term gains; a long-term loss only against
 * long-term gains. Same-day (intraday) trades are shown on their own
 * because they are usually taxed as business income at slab rates.
 */
import type { ClosedLot } from "../fifo";

export const STCG_RATE = 0.2;
export const LTCG_RATE = 0.125;
export const LTCG_EXEMPTION = 125_000;
export const CESS = 0.04;

/** Start year of the financial year a yyyy-mm-dd date falls in (2026-02-10 -> 2025). */
export function fyStartOf(date: string): number {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  return m >= 4 ? y : y - 1;
}

export function fyLabel(fyStart: number): string {
  return `FY ${fyStart}-${String((fyStart + 1) % 100).padStart(2, "0")}`;
}

export interface MfMonthLike {
  /** yyyy-mm-01 */
  month: string;
  withdrawal: number;
  current_value: number;
  /** Money in minus money out up to and including this month. */
  cumulativeInvested: number;
}

export interface TaxYear {
  fyStart: number;
  label: string;
  india: {
    trades: number;
    intraday: number;
    stcg: number;
    ltcg: number;
    fees: number;
    /** Best and worst closed trade of the year. */
    best: { symbol: string; pnl: number } | null;
    worst: { symbol: string; pnl: number } | null;
  };
  us: { trades: number; short: number; long: number };
  mf: { withdrawn: number; estGain: number };
  /** After set-off, before exemption. */
  netStcg: number;
  netLtcg: number;
  exemptionUsed: number;
  taxableStcg: number;
  taxableLtcg: number;
  estTax: number;
}

function blank(fyStart: number): TaxYear {
  return {
    fyStart, label: fyLabel(fyStart),
    india: { trades: 0, intraday: 0, stcg: 0, ltcg: 0, fees: 0, best: null, worst: null },
    us: { trades: 0, short: 0, long: 0 },
    mf: { withdrawn: 0, estGain: 0 },
    netStcg: 0, netLtcg: 0, exemptionUsed: 0, taxableStcg: 0, taxableLtcg: 0, estTax: 0,
  };
}

/** Share of a month's withdrawal that was profit, from the value before it and the money put in. Never below 0 (a withdrawal at a loss is not counted as a gain). */
export function mfGainShare(m: MfMonthLike): number {
  const valueBefore = m.current_value + m.withdrawal;
  const investedBefore = m.cumulativeInvested + m.withdrawal;
  if (valueBefore <= 0) return 0;
  return Math.min(1, Math.max(0, (valueBefore - investedBefore) / valueBefore));
}

export function buildTaxSummary(inLots: ClosedLot[], usLots: ClosedLot[], mfMonths: MfMonthLike[]): TaxYear[] {
  const years = new Map<number, TaxYear>();
  const get = (fy: number) => {
    let y = years.get(fy);
    if (!y) years.set(fy, (y = blank(fy)));
    return y;
  };

  for (const lot of inLots) {
    const y = get(fyStartOf(lot.sellDate));
    y.india.trades += 1;
    y.india.fees += lot.fees;
    if (lot.holdingDays === 0) y.india.intraday += lot.pnlAbs;
    else if (lot.holdingDays <= 365) y.india.stcg += lot.pnlAbs;
    else y.india.ltcg += lot.pnlAbs;
    if (!y.india.best || lot.pnlAbs > y.india.best.pnl) y.india.best = { symbol: lot.symbol, pnl: lot.pnlAbs };
    if (!y.india.worst || lot.pnlAbs < y.india.worst.pnl) y.india.worst = { symbol: lot.symbol, pnl: lot.pnlAbs };
  }
  for (const lot of usLots) {
    const y = get(fyStartOf(lot.sellDate));
    y.us.trades += 1;
    // US shares held by an Indian resident: long-term after 24 months.
    if (lot.holdingDays <= 730) y.us.short += lot.pnlAbs;
    else y.us.long += lot.pnlAbs;
  }
  for (const m of mfMonths) {
    if (!(m.withdrawal > 0)) continue;
    const y = get(fyStartOf(m.month));
    y.mf.withdrawn += m.withdrawal;
    // Treated as long-term: SIP money older than a year dominates a long-running portfolio. Newer units would be short-term.
    y.mf.estGain += m.withdrawal * mfGainShare(m);
  }

  for (const y of years.values()) {
    let st = y.india.stcg;
    let lt = y.india.ltcg + y.mf.estGain;
    if (st < 0 && lt > 0) {
      lt = Math.max(0, lt + st);
      st = 0;
    } else if (lt < 0 && st > 0) {
      // Long-term loss can't reduce short-term gains.
      lt = Math.min(0, lt);
    }
    y.netStcg = st;
    y.netLtcg = lt;
    y.taxableStcg = Math.max(0, st);
    const ltPositive = Math.max(0, lt);
    y.exemptionUsed = Math.min(LTCG_EXEMPTION, ltPositive);
    y.taxableLtcg = ltPositive - y.exemptionUsed;
    y.estTax = (y.taxableStcg * STCG_RATE + y.taxableLtcg * LTCG_RATE) * (1 + CESS);
  }
  return [...years.values()].sort((a, b) => b.fyStart - a.fyStart);
}
