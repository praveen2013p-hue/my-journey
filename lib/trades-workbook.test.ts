import { describe, expect, it } from "vitest";
import type { TradeExecutionRow } from "./db/schema-types";
import { matchFifoLots } from "./fifo";
import { buildTradesWorkbook, moneyFormat } from "./trades-workbook";

function ex(id: string, side: "buy" | "sell", date: string, qty: number, price: number, extra: Partial<TradeExecutionRow> = {}): TradeExecutionRow {
  return {
    id, user_id: "u", market: "IN", date, symbol: "SBIN", side, qty, price, fees: 0,
    strategy_tag_id: null, stop_loss: null, alert_id: null, notes: null, created_at: date, ...extra,
  };
}

describe("buildTradesWorkbook", () => {
  const executions = [
    ex("b1", "buy", "2026-11-01", 10, 100, { strategy_tag_id: "t1", notes: "breakout" }),
    ex("s1", "sell", "2026-11-10", 6, 120, { fees: 12 }),
    ex("b2", "buy", "2026-12-01", 5, 200, { symbol: "TCS" }),
  ];
  const { closedLots, openLots, unmatchedSells } = matchFifoLots(executions);
  const wb = buildTradesWorkbook({
    market: "IN",
    executions,
    closedLots,
    openLots,
    unmatchedSells,
    tagNamesById: new Map([["t1", "Breakout"]]),
    quotesBySymbol: new Map([["SBIN", { price: 110, previousClose: 105 }]]),
    todayIso: "2026-12-13",
    generatedAt: new Date("2026-12-13T08:00:00Z"),
  });

  it("has Summary, Open positions and Completed trades sheets", () => {
    expect(wb.worksheets.map((s) => s.name)).toEqual(["Summary", "Open positions", "Completed trades"]);
  });

  it("lists open lots with live P&L, and unpriced ones blank", () => {
    const open = wb.getWorksheet("Open positions")!;
    expect(open.rowCount).toBe(3);
    const sbin = open.getRow(2);
    expect(sbin.getCell(1).value).toBe("SBIN");
    expect(sbin.getCell(3).value).toBe(4); // qty held
    expect(sbin.getCell(9).value).toBe(40); // (110-100) x 4
    expect(sbin.getCell(15).value).toBe("Breakout");
    expect(open.getRow(3).getCell(7).value).toBeNull(); // TCS has no price
  });

  it("lists closed lots with realised P&L after charges", () => {
    const done = wb.getWorksheet("Completed trades")!;
    const r = done.getRow(2);
    expect(r.getCell(6).value).toBe(6);
    expect(r.getCell(10).value).toBe(108); // 6 x 20 - 12
    expect(r.getCell(11).value).toBeCloseTo(0.18);
    expect(r.getCell(15).value).toBe("Buy: breakout");
  });

  it("writes a real xlsx", async () => {
    const buf = await wb.xlsx.writeBuffer();
    expect(buf.byteLength).toBeGreaterThan(1000);
  });

  it("uses lakh grouping for rupees", () => {
    expect(moneyFormat("IN", 123456)).toBe('"₹"##\\,##\\,##0.00;-"₹"##\\,##\\,##0.00');
    expect(moneyFormat("IN", -12345678)).toContain('##\\,##\\,##\\,##0.00');
    expect(moneyFormat("IN", 999)).toBe('"₹"#,##0.00;-"₹"#,##0.00');
    expect(moneyFormat("US", 5)).toContain("#,##0.00");
  });
});
