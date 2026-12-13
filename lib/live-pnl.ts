/**
 * Live (unrealised) profit/loss for open trades on the Market Business
 * pages. Pure maths so it is unit-tested; the table feeds it the latest
 * quote per stock from useQuotes (Yahoo, ~15 min delayed for India).
 *
 * Like a broker's holdings screen, unrealised P&L here is before charges:
 * (live price - buy price) x qty still held. Charges show up in the
 * realised P&L once the trade is closed.
 */

export interface LiveQuote {
  price: number;
  previousClose: number | null;
  asOf?: string;
  stale?: boolean;
}

export interface OpenLotInput {
  symbol: string;
  buyDate: string;
  buyPrice: number;
  qty: number;
}

export interface LiveLot {
  ltp: number | null;
  invested: number;
  currentValue: number | null;
  pnl: number | null;
  pnlPct: number | null;
  /** Today's move for the qty held: (ltp - previous close) x qty. A lot bought today counts from its buy price. */
  dayChange: number | null;
  dayChangePct: number | null;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function liveLot(lot: OpenLotInput, quote: LiveQuote | null | undefined, todayIso: string): LiveLot {
  const invested = round2(lot.qty * lot.buyPrice);
  const ltp = quote && Number.isFinite(quote.price) && quote.price > 0 ? quote.price : null;
  if (ltp === null) {
    return { ltp: null, invested, currentValue: null, pnl: null, pnlPct: null, dayChange: null, dayChangePct: null };
  }
  const currentValue = round2(ltp * lot.qty);
  const pnl = round2(currentValue - invested);
  const pnlPct = invested > 0 ? (pnl / invested) * 100 : null;
  const base = lot.buyDate >= todayIso ? lot.buyPrice : quote?.previousClose ?? null;
  const dayChange = base !== null && base > 0 ? round2((ltp - base) * lot.qty) : null;
  const dayChangePct = base !== null && base > 0 ? ((ltp - base) / base) * 100 : null;
  return { ltp, invested, currentValue, pnl, pnlPct, dayChange, dayChangePct };
}

export interface LiveSummary {
  invested: number;
  /** Invested amount of the lots that have a live price - the base for pnlPct. */
  pricedInvested: number;
  currentValue: number | null;
  pnl: number | null;
  pnlPct: number | null;
  dayChange: number | null;
  dayChangePct: number | null;
  priced: number;
  total: number;
}

/** Totals over every open lot. Lots without a price count in `invested` only, so a missing quote never fakes a loss. */
export function summariseLive(lots: LiveLot[]): LiveSummary {
  let invested = 0;
  let pricedInvested = 0;
  let currentValue = 0;
  let dayChange = 0;
  let dayBase = 0;
  let priced = 0;
  let anyDay = false;
  for (const l of lots) {
    invested += l.invested;
    if (l.currentValue === null) continue;
    priced++;
    pricedInvested += l.invested;
    currentValue += l.currentValue;
    if (l.dayChange !== null) {
      anyDay = true;
      dayChange += l.dayChange;
      dayBase += l.currentValue - l.dayChange;
    }
  }
  const pnl = priced ? round2(currentValue - pricedInvested) : null;
  return {
    invested: round2(invested),
    pricedInvested: round2(pricedInvested),
    currentValue: priced ? round2(currentValue) : null,
    pnl,
    pnlPct: pnl !== null && pricedInvested > 0 ? (pnl / pricedInvested) * 100 : null,
    dayChange: anyDay ? round2(dayChange) : null,
    dayChangePct: anyDay && dayBase > 0 ? (dayChange / dayBase) * 100 : null,
    priced,
    total: lots.length,
  };
}

/** Yahoo ticker to ask for when a stock has no saved mapping yet (new symbol typed in the order window). */
export function guessProviderSymbol(market: "IN" | "US", symbol: string): string | null {
  const s = symbol.trim().toUpperCase();
  if (!/^[A-Z0-9&^.\-_]{1,20}$/.test(s)) return null;
  if (market === "US") return s;
  if (s.startsWith("^") || /\.(NS|BO)$/.test(s)) return s;
  return `${s}.NS`;
}
