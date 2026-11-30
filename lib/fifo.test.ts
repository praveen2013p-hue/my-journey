import { describe, expect, it } from "vitest";
import type { TradeExecutionRow } from "./db/schema-types";
import { matchFifoLots } from "./fifo";

let seq = 0;
function execution(overrides: Partial<TradeExecutionRow>): TradeExecutionRow {
  seq += 1;
  return {
    id: `exec-${seq}`,
    user_id: "praveen2013p@gmail.com",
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
    created_at: `2026-01-01T00:00:0${seq}.000Z`,
    ...overrides,
  };
}

describe("matchFifoLots", () => {
  it("returns nothing for no executions", () => {
    const result = matchFifoLots([]);
    expect(result.closedLots).toHaveLength(0);
    expect(result.openLots).toHaveLength(0);
    expect(result.unmatchedSells).toHaveLength(0);
  });

  it("a single buy with no sell is one open lot", () => {
    const buy = execution({ side: "buy", qty: 10, price: 100, date: "2026-01-01" });
    const result = matchFifoLots([buy]);
    expect(result.closedLots).toHaveLength(0);
    expect(result.openLots).toEqual([
      expect.objectContaining({ symbol: "AAPL", qty: 10, buyPrice: 100, buyDate: "2026-01-01" }),
    ]);
  });

  it("a full sell closes the whole lot with correct P&L, %, and holding days", () => {
    const buy = execution({ side: "buy", qty: 10, price: 100, date: "2026-01-01" });
    const sell = execution({ side: "sell", qty: 10, price: 120, date: "2026-01-11" });
    const result = matchFifoLots([buy, sell]);
    expect(result.openLots).toHaveLength(0);
    expect(result.closedLots).toHaveLength(1);
    const lot = result.closedLots[0];
    expect(lot.qty).toBe(10);
    expect(lot.pnlAbs).toBe(200); // (120-100)*10
    expect(lot.pnlPct).toBe(20); // 200 / (100*10) * 100
    expect(lot.holdingDays).toBe(10);
  });

  it("a partial sell leaves the rest as an open lot", () => {
    const buy = execution({ side: "buy", qty: 100, price: 10, date: "2026-01-01" });
    const sell = execution({ side: "sell", qty: 40, price: 15, date: "2026-02-01" });
    const result = matchFifoLots([buy, sell]);
    expect(result.closedLots).toHaveLength(1);
    expect(result.closedLots[0].qty).toBe(40);
    expect(result.openLots).toHaveLength(1);
    expect(result.openLots[0].qty).toBe(60);
    expect(result.openLots[0].buyPrice).toBe(10);
  });

  it("a sell spanning two buy lots matches the OLDEST lot first (FIFO)", () => {
    const buy1 = execution({ side: "buy", qty: 50, price: 10, date: "2026-01-01" });
    const buy2 = execution({ side: "buy", qty: 50, price: 12, date: "2026-02-01" });
    const sell = execution({ side: "sell", qty: 80, price: 15, date: "2026-03-01" });
    const result = matchFifoLots([buy1, buy2, sell]);

    expect(result.closedLots).toHaveLength(2);
    const [first, second] = result.closedLots;
    expect(first.qty).toBe(50);
    expect(first.buyPrice).toBe(10); // consumed buy1 fully, oldest first
    expect(second.qty).toBe(30);
    expect(second.buyPrice).toBe(12); // then 30 of buy2

    expect(result.openLots).toHaveLength(1);
    expect(result.openLots[0].qty).toBe(20); // 50 - 30 left on buy2
    expect(result.openLots[0].buyPrice).toBe(12);
  });

  it("handles fractional share quantities", () => {
    const buy = execution({ side: "buy", qty: 0.5, price: 200, date: "2026-01-01" });
    const sell = execution({ side: "sell", qty: 0.5, price: 220, date: "2026-01-02" });
    const result = matchFifoLots([buy, sell]);
    expect(result.closedLots).toHaveLength(1);
    expect(result.closedLots[0].qty).toBe(0.5);
    expect(result.closedLots[0].pnlAbs).toBe(10); // (220-200)*0.5
  });

  it("a same-day buy is available to match a same-day sell (buys sort before sells)", () => {
    const buy = execution({ side: "buy", qty: 10, price: 100, date: "2026-01-01" });
    const sell = execution({ side: "sell", qty: 10, price: 105, date: "2026-01-01" });
    // Pass sell before buy in input order to prove sorting, not insertion order, decides it.
    const result = matchFifoLots([sell, buy]);
    expect(result.closedLots).toHaveLength(1);
    expect(result.closedLots[0].holdingDays).toBe(0);
    expect(result.unmatchedSells).toHaveLength(0);
  });

  it("reports an oversell instead of throwing, and still closes what it can", () => {
    const buy = execution({ side: "buy", qty: 10, price: 100, date: "2026-01-01" });
    const sell = execution({ side: "sell", qty: 15, price: 110, date: "2026-01-05" });
    const result = matchFifoLots([buy, sell]);
    expect(result.closedLots).toHaveLength(1);
    expect(result.closedLots[0].qty).toBe(10);
    expect(result.openLots).toHaveLength(0);
    expect(result.unmatchedSells).toEqual([
      expect.objectContaining({ symbol: "AAPL", qty: 5 }),
    ]);
  });

  it("allocates buy-side and sell-side fees proportionally across a partial sell", () => {
    const buy = execution({ side: "buy", qty: 100, price: 10, fees: 10, date: "2026-01-01" });
    const sell = execution({ side: "sell", qty: 50, price: 12, fees: 6, date: "2026-02-01" });
    const result = matchFifoLots([buy, sell]);

    const closed = result.closedLots[0];
    // Half the buy's 100-share fee ($5) + all of the sell's fee ($6, since the
    // sell is fully consumed by this one match) = $11 allocated to this lot.
    expect(closed.fees).toBe(11);
    expect(closed.pnlAbs).toBe((12 - 10) * 50 - 11); // 100 - 11 = 89

    const open = result.openLots[0];
    expect(open.qty).toBe(50);
    expect(open.fees).toBe(5); // remaining half of the buy's fee
  });

  it("computes R-multiple from the buy lot's stop loss, and null when there's no defined risk", () => {
    const withStop = execution({ side: "buy", qty: 10, price: 100, stop_loss: 90, date: "2026-01-01" });
    const sell1 = execution({ side: "sell", qty: 10, price: 120, date: "2026-01-10" });
    const r1 = matchFifoLots([withStop, sell1]).closedLots[0].rMultiple;
    expect(r1).toBeCloseTo(2, 5); // (120-100)/(100-90) = 2R

    const noStop = execution({ side: "buy", qty: 10, price: 100, stop_loss: null, date: "2026-01-01" });
    const sell2 = execution({ side: "sell", qty: 10, price: 120, date: "2026-01-10" });
    expect(matchFifoLots([noStop, sell2]).closedLots[0].rMultiple).toBeNull();

    const stopAboveBuy = execution({ side: "buy", qty: 10, price: 100, stop_loss: 105, date: "2026-01-01" });
    const sell3 = execution({ side: "sell", qty: 10, price: 120, date: "2026-01-10" });
    expect(matchFifoLots([stopAboveBuy, sell3]).closedLots[0].rMultiple).toBeNull();
  });

  it("carries the buy lot's strategy tag and alert id onto the closed lot", () => {
    const buy = execution({ side: "buy", qty: 10, price: 100, strategy_tag_id: "tag-1", alert_id: "alert-1" });
    const sell = execution({ side: "sell", qty: 10, price: 110, date: "2026-01-10" });
    const closed = matchFifoLots([buy, sell]).closedLots[0];
    expect(closed.strategyTagId).toBe("tag-1");
    expect(closed.alertId).toBe("alert-1");
  });

  it("keeps different symbols' FIFO queues independent", () => {
    const buyAapl = execution({ symbol: "AAPL", side: "buy", qty: 10, price: 100, date: "2026-01-01" });
    const buyMsft = execution({ symbol: "MSFT", side: "buy", qty: 5, price: 300, date: "2026-01-01" });
    const sellAapl = execution({ symbol: "AAPL", side: "sell", qty: 10, price: 110, date: "2026-01-05" });
    const result = matchFifoLots([buyAapl, buyMsft, sellAapl]);
    expect(result.closedLots).toHaveLength(1);
    expect(result.closedLots[0].symbol).toBe("AAPL");
    expect(result.openLots).toEqual([expect.objectContaining({ symbol: "MSFT", qty: 5 })]);
  });

  it("fully closes a fractional-share lot even when float subtraction leaves a tiny positive residue", () => {
    // 0.1 + 0.1 + 0.1 === 0.30000000000000004 in IEEE 754 - selling the
    // "same" 0.3 shares in one sell then leaves a residue of ~5.5e-17,
    // which a naive `remainingQty <= 0` check does not treat as closed.
    const buyQty = 0.1 + 0.1 + 0.1;
    const buy = execution({ side: "buy", qty: buyQty, price: 100, date: "2026-01-01" });
    const sell = execution({ side: "sell", qty: 0.3, price: 110, date: "2026-01-02" });
    const result = matchFifoLots([buy, sell]);
    expect(result.openLots).toHaveLength(0);
    expect(result.unmatchedSells).toHaveLength(0);
    expect(result.closedLots).toHaveLength(1);
  });
});
