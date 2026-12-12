import { describe, expect, it } from "vitest";
import type { CashFlowRow, TradeExecutionRow } from "./db/schema-types";
import {
  buildTradeLog,
  splitTradeLog,
  computeCashBalance,
  computeEquity,
  computeMonthlyRealizedPnl,
  computeNetContributions,
  computePositions,
  computeXirrForCapitalTracker,
  wouldCashGoNegative,
} from "./capital-ledger";
import type { ClosedLot, OpenLot, UnmatchedSell } from "./fifo";

let seq = 0;
function cashFlow(overrides: Partial<CashFlowRow>): CashFlowRow {
  seq += 1;
  return {
    id: `cf-${seq}`,
    user_id: "u1",
    market: "US",
    date: "2026-01-01",
    type: "deposit",
    amount: 1000,
    inr_amount: null,
    fx_rate: null,
    note: null,
    created_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function execution(overrides: Partial<TradeExecutionRow>): TradeExecutionRow {
  seq += 1;
  return {
    id: `exec-${seq}`,
    user_id: "u1",
    market: "US",
    date: "2026-01-01",
    symbol: "AAPL",
    side: "buy",
    qty: 10,
    price: 100,
    fees: 0,
    strategy_tag_id: null,
    stop_loss: null,
    alert_id: null,
    notes: null,
    created_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function openLot(overrides: Partial<OpenLot>): OpenLot {
  return {
    buyExecutionId: "exec-1",
    symbol: "AAPL",
    buyDate: "2026-01-01",
    qty: 10,
    buyPrice: 100,
    fees: 0,
    strategyTagId: null,
    stopLoss: null,
    alertId: null,
    ...overrides,
  };
}

describe("computeCashBalance", () => {
  it("adds deposits and dividends, subtracts withdrawals and fees", () => {
    const cash = computeCashBalance(
      [
        cashFlow({ type: "deposit", amount: 10000 }),
        cashFlow({ type: "withdrawal", amount: 2000 }),
        cashFlow({ type: "dividend", amount: 50 }),
        cashFlow({ type: "fee_other", amount: 5 }),
      ],
      [],
    );
    expect(cash).toBe(10000 - 2000 + 50 - 5);
  });

  it("subtracts buys (+fees) and adds sells (-fees)", () => {
    const cash = computeCashBalance(
      [cashFlow({ type: "deposit", amount: 10000 })],
      [
        execution({ side: "buy", qty: 10, price: 100, fees: 1 }),
        execution({ side: "sell", qty: 5, price: 120, fees: 1 }),
      ],
    );
    // 10000 - (1000+1) + (600-1) = 9598
    expect(cash).toBe(9598);
  });

  it("is zero with no activity at all", () => {
    expect(computeCashBalance([], [])).toBe(0);
  });
});

describe("wouldCashGoNegative", () => {
  it("warns when a buy would exceed current cash", () => {
    expect(wouldCashGoNegative(500, 10, 100, 1)).toBe(true); // costs 1001
  });

  it("does not warn when cash covers the buy exactly or with room to spare", () => {
    expect(wouldCashGoNegative(1001, 10, 100, 1)).toBe(false);
    expect(wouldCashGoNegative(2000, 10, 100, 1)).toBe(false);
  });
});

describe("computeNetContributions", () => {
  it("nets deposits minus withdrawals, ignoring dividends and fees", () => {
    const net = computeNetContributions([
      cashFlow({ type: "deposit", amount: 10000 }),
      cashFlow({ type: "deposit", amount: 6000 }),
      cashFlow({ type: "withdrawal", amount: 1000 }),
      cashFlow({ type: "dividend", amount: 999 }),
      cashFlow({ type: "fee_other", amount: 999 }),
    ]);
    expect(net).toBe(15000);
  });
});

describe("computePositions", () => {
  it("aggregates multiple open lots of the same symbol into one row with a weighted avg cost", () => {
    const lots = [
      openLot({ symbol: "AAPL", qty: 10, buyPrice: 100, buyDate: "2026-01-01" }),
      openLot({ symbol: "AAPL", qty: 10, buyPrice: 120, buyDate: "2026-02-01" }),
    ];
    const rows = computePositions(lots, new Map(), "2026-03-01");
    expect(rows).toHaveLength(1);
    expect(rows[0].qty).toBe(20);
    expect(rows[0].avgCost).toBe(110); // (10*100 + 10*120) / 20
    expect(rows[0].oldestBuyDate).toBe("2026-01-01");
    expect(rows[0].daysHeld).toBe(59);
  });

  it("values a position at market price when a quote is available", () => {
    const lots = [openLot({ symbol: "AAPL", qty: 10, buyPrice: 100, buyDate: "2026-01-01" })];
    const rows = computePositions(lots, new Map([["AAPL", 150]]), "2026-01-10");
    expect(rows[0].currentPrice).toBe(150);
    expect(rows[0].marketValue).toBe(1500);
    expect(rows[0].unrealizedPnlAbs).toBe(500);
    expect(rows[0].unrealizedPnlPct).toBe(50);
  });

  it("leaves price/market value/unrealized P&L null when no quote is available - never a guess", () => {
    const lots = [openLot({ symbol: "AAPL", qty: 10, buyPrice: 100 })];
    const rows = computePositions(lots, new Map(), "2026-01-10");
    expect(rows[0].currentPrice).toBeNull();
    expect(rows[0].marketValue).toBeNull();
    expect(rows[0].unrealizedPnlAbs).toBeNull();
    expect(rows[0].unrealizedPnlPct).toBeNull();
  });

  it("returns nothing for zero open lots", () => {
    expect(computePositions([], new Map(), "2026-01-10")).toEqual([]);
  });
});

describe("computeEquity", () => {
  it("sums cash and every position's market value", () => {
    const positions = [
      { ...openLotAsPosition(), marketValue: 1500, costBasis: 1000 },
      { ...openLotAsPosition(), marketValue: 300, costBasis: 300 },
    ];
    expect(computeEquity(2000, positions)).toBe(2000 + 1500 + 300);
  });

  it("falls back to cost basis for a position with no live price (never treats it as worth 0)", () => {
    const positions = [{ ...openLotAsPosition(), marketValue: null, costBasis: 1000 }];
    expect(computeEquity(2000, positions)).toBe(3000);
  });
});

describe("computeXirrForCapitalTracker", () => {
  it("matches the simple-interest rate for a single deposit held exactly one year", () => {
    const rate = computeXirrForCapitalTracker(
      [cashFlow({ date: "2025-01-01", type: "deposit", amount: 10000 })],
      11000,
      "2026-01-01",
    );
    expect(rate).not.toBeNull();
    expect(rate!).toBeCloseTo(10, 1);
  });

  it("handles multiple deposits at different dates and sizes", () => {
    const rate = computeXirrForCapitalTracker(
      [
        cashFlow({ date: "2025-01-01", type: "deposit", amount: 10000 }),
        cashFlow({ date: "2025-07-01", type: "deposit", amount: 5000 }),
      ],
      16000,
      "2026-01-01",
    );
    expect(rate).not.toBeNull();
    expect(rate!).toBeGreaterThan(0);
  });

  it("treats a withdrawal as a positive cash flow back to the investor", () => {
    const rate = computeXirrForCapitalTracker(
      [
        cashFlow({ date: "2025-01-01", type: "deposit", amount: 10000 }),
        cashFlow({ date: "2025-06-01", type: "withdrawal", amount: 2000 }),
      ],
      9000,
      "2026-01-01",
    );
    expect(rate).not.toBeNull();
  });

  it("ignores dividend and fee_other rows - they're not external cash flows", () => {
    const rate = computeXirrForCapitalTracker(
      [
        cashFlow({ date: "2025-01-01", type: "deposit", amount: 10000 }),
        cashFlow({ date: "2025-06-01", type: "dividend", amount: 500 }),
        cashFlow({ date: "2025-07-01", type: "fee_other", amount: 50 }),
      ],
      11000,
      "2026-01-01",
    );
    const withoutNoise = computeXirrForCapitalTracker(
      [cashFlow({ date: "2025-01-01", type: "deposit", amount: 10000 })],
      11000,
      "2026-01-01",
    );
    expect(rate).toBeCloseTo(withoutNoise!, 5);
  });

  it("is null with no deposits or withdrawals at all", () => {
    expect(computeXirrForCapitalTracker([], 5000, "2026-01-01")).toBeNull();
    expect(
      computeXirrForCapitalTracker([cashFlow({ type: "dividend", amount: 100 })], 5000, "2026-01-01"),
    ).toBeNull();
  });
});

function closedLot(overrides: Partial<ClosedLot>): ClosedLot {
  return {
    buyExecutionId: "buy-1",
    sellExecutionId: "sell-1",
    symbol: "AAPL",
    buyDate: "2026-01-01",
    sellDate: "2026-01-15",
    qty: 10,
    buyPrice: 100,
    sellPrice: 110,
    fees: 0,
    pnlAbs: 100,
    pnlPct: 10,
    holdingDays: 14,
    rMultiple: null,
    strategyTagId: null,
    stopLoss: null,
    alertId: null,
    ...overrides,
  };
}

describe("computeMonthlyRealizedPnl", () => {
  it("is empty with no closed lots", () => {
    expect(computeMonthlyRealizedPnl([])).toEqual([]);
  });

  it("sums multiple closed lots within the same month, incl. deployed capital and return %", () => {
    // Both lots default to buyPrice 100 * qty 10 = $1,000 deployed each -> $2,000 for the month.
    const years = computeMonthlyRealizedPnl([
      closedLot({ sellDate: "2026-03-05", pnlAbs: 100 }),
      closedLot({ sellDate: "2026-03-20", pnlAbs: -40 }),
    ]);
    expect(years).toEqual([
      {
        year: "2026",
        months: [{ month: "2026-03", pnlAbs: 60, closedTrades: 2, deployedCapital: 2000, returnPct: 3 }],
        yearTotal: 60,
        yearDeployedCapital: 2000,
        yearReturnPct: 3,
      },
    ]);
  });

  it("groups months ascending within a year and years descending (most recent first)", () => {
    const years = computeMonthlyRealizedPnl([
      closedLot({ sellDate: "2025-11-01", pnlAbs: 50 }),
      closedLot({ sellDate: "2026-01-01", pnlAbs: 200 }),
      closedLot({ sellDate: "2026-03-01", pnlAbs: -30 }),
    ]);
    expect(years.map((y) => y.year)).toEqual(["2026", "2025"]);
    expect(years[0].months.map((m) => m.month)).toEqual(["2026-01", "2026-03"]);
    expect(years[0].yearTotal).toBe(170);
    expect(years[1].yearTotal).toBe(50);
  });

  it("weights the return % by each lot's own capital, not a plain average of per-lot returns", () => {
    // A $10,000 trade making $100 (+1%) and a $100 trade making $50 (+50%) -
    // naively averaging the two percentages would say +25.5%, but the
    // month only actually returned $150 on $10,100 deployed - about +1.5%.
    const years = computeMonthlyRealizedPnl([
      closedLot({ sellDate: "2026-05-01", buyPrice: 100, qty: 100, pnlAbs: 100 }),
      closedLot({ sellDate: "2026-05-10", buyPrice: 100, qty: 1, pnlAbs: 50 }),
    ]);
    const month = years[0].months[0];
    expect(month.deployedCapital).toBe(10100);
    expect(month.returnPct).toBeCloseTo(1.49, 2);
  });

  it("returnPct is null when there's no closed-lot capital to divide by (defensive - shouldn't happen in practice)", () => {
    const years = computeMonthlyRealizedPnl([closedLot({ sellDate: "2026-06-01", buyPrice: 0, qty: 10, pnlAbs: 0 })]);
    expect(years[0].months[0].returnPct).toBeNull();
    expect(years[0].yearReturnPct).toBeNull();
  });
});

function unmatchedSell(overrides: Partial<UnmatchedSell>): UnmatchedSell {
  return {
    sellExecutionId: "sell-1",
    symbol: "AAPL",
    date: "2026-01-20",
    qty: 2,
    ...overrides,
  };
}

describe("buildTradeLog", () => {
  it("a fully-closed buy shows only as one completed row, not a separate buy row", () => {
    const buy = execution({ side: "buy", qty: 10, date: "2026-01-01" });
    const sell = execution({ side: "sell", qty: 10, date: "2026-01-15" });
    const lot = closedLot({ buyExecutionId: buy.id, sellExecutionId: sell.id, qty: 10 });
    const rows = buildTradeLog([buy, sell], [lot], [], []);
    expect(rows).toEqual([{ kind: "completed", closedLot: lot }]);
  });

  it("a buy with nothing sold against it shows as one open row", () => {
    const buy = execution({ side: "buy", qty: 10, date: "2026-01-01" });
    const lot = openLot({ buyExecutionId: buy.id, qty: 10, buyDate: "2026-01-01" });
    const rows = buildTradeLog([buy], [], [lot], []);
    expect(rows).toEqual([{ kind: "open", execution: buy, remainingQty: 10 }]);
  });

  it("a partially-sold buy shows both its open row (remaining qty) and a completed row (sold portion)", () => {
    const buy = execution({ side: "buy", qty: 10, date: "2026-01-01" });
    const sell = execution({ side: "sell", qty: 4, date: "2026-01-10" });
    const open = openLot({ buyExecutionId: buy.id, qty: 6, buyDate: "2026-01-01" });
    const lot = closedLot({ buyExecutionId: buy.id, sellExecutionId: sell.id, qty: 4 });
    const rows = buildTradeLog([buy, sell], [lot], [open], []);
    expect(rows).toContainEqual({ kind: "open", execution: buy, remainingQty: 6 });
    expect(rows).toContainEqual({ kind: "completed", closedLot: lot });
    expect(rows).toHaveLength(2);
  });

  it("an oversold sell shows the unmatched portion as its own row", () => {
    const sell = execution({ side: "sell", qty: 10, date: "2026-01-20" });
    const unmatched = unmatchedSell({ sellExecutionId: sell.id, qty: 10 });
    const rows = buildTradeLog([sell], [], [], [unmatched]);
    expect(rows).toEqual([{ kind: "unmatched_sell", execution: sell, unmatchedQty: 10 }]);
  });

  it("sorts rows by their most relevant date, newest first", () => {
    const oldBuy = execution({ side: "buy", qty: 5, date: "2025-01-01" });
    const openRow = openLot({ buyExecutionId: oldBuy.id, qty: 5, buyDate: "2025-01-01" });
    const lot = closedLot({ buyDate: "2025-06-01", sellDate: "2026-03-01" });
    const unmatchedSellExec = execution({ side: "sell", qty: 1, date: "2025-09-01" });
    const unmatched = unmatchedSell({ sellExecutionId: unmatchedSellExec.id, date: "2025-09-01", qty: 1 });

    const rows = buildTradeLog([oldBuy, unmatchedSellExec], [lot], [openRow], [unmatched]);
    expect(rows.map((r) => r.kind)).toEqual(["completed", "unmatched_sell", "open"]);
  });
});

function openLotAsPosition() {
  return {
    symbol: "AAPL",
    qty: 10,
    avgCost: 100,
    costBasis: 1000,
    oldestBuyDate: "2026-01-01",
    daysHeld: 10,
    currentPrice: null as number | null,
    marketValue: null as number | null,
    unrealizedPnlAbs: null as number | null,
    unrealizedPnlPct: null as number | null,
  };
}

describe("splitTradeLog", () => {
  it("puts a part-sold buy's remainder in Open and its sold part in Completed, with correct totals", () => {
    const buy = execution({ side: "buy", qty: 10, price: 100, date: "2026-01-01", symbol: "AAPL" });
    const buy2 = execution({ side: "buy", qty: 5, price: 50, date: "2026-01-02", symbol: "MSFT" });
    const sell = execution({ side: "sell", qty: 4, date: "2026-01-10" });
    const oversold = execution({ side: "sell", qty: 3, date: "2026-01-12", symbol: "TSLA" });
    const lotWin = closedLot({ buyExecutionId: buy.id, sellExecutionId: sell.id, qty: 4, pnlAbs: 80, pnlPct: 10, holdingDays: 9 });
    const lotLoss = closedLot({ buyExecutionId: buy.id, sellExecutionId: sell.id, qty: 1, pnlAbs: -20, pnlPct: -4, holdingDays: 3 });
    const rows = buildTradeLog(
      [buy, buy2, sell, oversold],
      [lotWin, lotLoss],
      [
        openLot({ buyExecutionId: buy.id, qty: 6, buyDate: "2026-01-01" }),
        openLot({ buyExecutionId: buy2.id, qty: 5, buyDate: "2026-01-02" }),
      ],
      [unmatchedSell({ sellExecutionId: oversold.id, qty: 3 })],
    );
    const tabs = splitTradeLog(rows);
    expect(tabs.open.map((r) => r.remainingQty).sort()).toEqual([5, 6]);
    expect(tabs.completed).toHaveLength(2);
    expect(tabs.unmatched).toHaveLength(1);
    expect(tabs.openSummary).toEqual({ positions: 2, symbols: 2, invested: 850 });
    expect(tabs.completedSummary).toEqual({ trades: 2, realisedPnl: 60, avgReturnPct: 3, avgDays: 6 });
  });

  it("empty log gives empty tabs and no average return", () => {
    const tabs = splitTradeLog([]);
    expect(tabs.completedSummary.avgReturnPct).toBeNull();
    expect(tabs.completedSummary.avgDays).toBeNull();
    expect(tabs.openSummary.invested).toBe(0);
  });
});
