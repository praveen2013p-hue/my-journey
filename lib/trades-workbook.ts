/**
 * "Export to Excel" on Indian / US Market Business (Dec 2026 ask): every
 * open position and every completed trade in one .xlsx, with a Summary
 * sheet on top. Built server-side with exceljs (a server-external package,
 * see next.config.ts); this module is pure (data in, workbook out) so it is
 * unit-tested, the route only gathers the data behind the session check.
 *
 * Money uses lakh/crore grouping on the India sheet (₹12,34,567.50) and
 * thousands on the US one; % cells are real percentages (0.0523 shown as
 * 5.23%) so sorting and formulas work in Excel.
 */

import ExcelJS from "exceljs";
import { buildTradeLog, splitTradeLog } from "./capital-ledger";
import type { Market, TradeExecutionRow } from "./db/schema-types";
import type { ClosedLot, OpenLot, UnmatchedSell } from "./fifo";
import { liveLot, summariseLive, type LiveQuote } from "./live-pnl";
import { daysBetween } from "./trade-stats";

export interface TradesWorkbookInput {
  market: Market;
  executions: TradeExecutionRow[];
  closedLots: ClosedLot[];
  openLots: OpenLot[];
  unmatchedSells: UnmatchedSell[];
  tagNamesById: Map<string, string>;
  /** Live quote per app symbol (already resolved from the Yahoo ticker); missing = no price. */
  quotesBySymbol: Map<string, LiveQuote>;
  todayIso: string;
  generatedAt: Date;
}

/**
 * Excel number format for a money cell. Rupees use lakh/crore grouping
 * (₹12,34,567.50). Excel's own grouping is thousands-only and its
 * conditional formats drop the minus sign on negatives, so the grouping
 * is picked per cell from the value's size, with an explicit negative part.
 */
export function moneyFormat(market: Market, value: number | null = 0): string {
  if (market === "US") return '"$"#,##0.00;-"$"#,##0.00';
  const abs = Math.abs(value ?? 0);
  const body = abs >= 1e7 ? '##\\,##\\,##\\,##0.00' : abs >= 1e5 ? '##\\,##\\,##0.00' : "#,##0.00";
  return `"₹"${body};-"₹"${body}`;
}
const PCT = '+0.00%;[Red]-0.00%;0.00%';
const QTY = "#,##0.####";
const DATE = "dd-mmm-yyyy";

const HEADER_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F3A5F" } };
const TITLE_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F0E8" } };
const GREEN = "FF1E8E4E";
const RED = "FFC0392B";

function isoToDate(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

type ColKind = "text" | "date" | "money" | "price" | "qty" | "pct" | "int" | "signedMoney" | "num";
interface Col {
  header: string;
  width: number;
  kind: ColKind;
}

function addTable(
  sheet: ExcelJS.Worksheet,
  market: Market,
  cols: Col[],
  rows: Array<Array<string | number | Date | null>>,
) {
  sheet.columns = cols.map((c) => ({ header: c.header, width: c.width }));
  const head = sheet.getRow(1);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = HEADER_FILL;
  head.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  head.height = 30;
  for (const r of rows) sheet.addRow(r);
  cols.forEach((c, i) => {
    const col = sheet.getColumn(i + 1);
    if (c.kind === "date") col.numFmt = DATE;
    if (c.kind === "money" || c.kind === "signedMoney" || c.kind === "price") {
      col.eachCell({ includeEmpty: false }, (cell, rowNumber) => {
        if (rowNumber > 1 && typeof cell.value === "number") cell.numFmt = moneyFormat(market, cell.value);
      });
    }
    if (c.kind === "qty") col.numFmt = QTY;
    if (c.kind === "pct") col.numFmt = PCT;
    if (c.kind === "int") col.numFmt = "0";
    if (c.kind === "num") col.numFmt = "0.00";
    if (c.kind !== "text") col.alignment = { horizontal: "right" };
    if (c.kind === "signedMoney" || c.kind === "pct") {
      col.eachCell({ includeEmpty: false }, (cell, rowNumber) => {
        if (rowNumber === 1 || typeof cell.value !== "number") return;
        cell.font = { bold: c.kind === "signedMoney", color: { argb: cell.value < 0 ? RED : GREEN } };
      });
    }
  });
  head.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  sheet.views = [{ state: "frozen", xSplit: 1, ySplit: 1 }];
  if (rows.length > 0) {
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: cols.length } };
  }
}

export function buildTradesWorkbook(input: TradesWorkbookInput): ExcelJS.Workbook {
  const { market, executions, closedLots, openLots, unmatchedSells, tagNamesById, quotesBySymbol, todayIso } = input;
  const byId = new Map(executions.map((e) => [e.id, e]));
  const tabs = splitTradeLog(buildTradeLog(executions, closedLots, openLots, unmatchedSells));
  const tagName = (id: string | null) => (id ? tagNamesById.get(id) ?? "" : "");

  const wb = new ExcelJS.Workbook();
  wb.creator = "My Journey";
  wb.created = input.generatedAt;
  const summary = wb.addWorksheet("Summary", { properties: { tabColor: { argb: "FFC9A227" } } });
  const openSheet = wb.addWorksheet("Open positions", { properties: { tabColor: { argb: "FF2F6FD6" } } });
  const doneSheet = wb.addWorksheet("Completed trades", { properties: { tabColor: { argb: "FF1E8E4E" } } });

  // ---- Open positions -------------------------------------------------------
  const openLive = tabs.open.map(({ execution, remainingQty }) =>
    liveLot(
      { symbol: execution.symbol, buyDate: execution.date, buyPrice: execution.price, qty: remainingQty },
      quotesBySymbol.get(execution.symbol),
      todayIso,
    ),
  );
  const openRows = [...tabs.open]
    .map((r, i) => ({ r, lv: openLive[i] }))
    .sort((a, b) => (a.r.execution.date < b.r.execution.date ? -1 : a.r.execution.date > b.r.execution.date ? 1 : 0))
    .map(({ r: { execution: e, remainingQty }, lv }) => [
      e.symbol,
      isoToDate(e.date),
      remainingQty,
      e.qty,
      e.price,
      lv.invested,
      lv.ltp,
      lv.currentValue,
      lv.pnl,
      lv.pnlPct !== null ? lv.pnlPct / 100 : null,
      lv.dayChange,
      daysBetween(e.date, todayIso),
      e.fees || null,
      e.stop_loss,
      tagName(e.strategy_tag_id),
      e.notes ?? "",
    ]);
  addTable(
    openSheet,
    market,
    [
      { header: "Symbol", width: 16, kind: "text" },
      { header: "Buy date", width: 13, kind: "date" },
      { header: "Qty held", width: 10, kind: "qty" },
      { header: "Qty bought", width: 10, kind: "qty" },
      { header: "Buy price", width: 13, kind: "price" },
      { header: "Invested", width: 15, kind: "money" },
      { header: "Live price", width: 13, kind: "price" },
      { header: "Value now", width: 15, kind: "money" },
      { header: "Unrealised P&L", width: 15, kind: "signedMoney" },
      { header: "P&L %", width: 10, kind: "pct" },
      { header: "Today's change", width: 14, kind: "signedMoney" },
      { header: "Days held", width: 9, kind: "int" },
      { header: "Charges", width: 11, kind: "money" },
      { header: "Stop loss", width: 12, kind: "price" },
      { header: "Strategy tag", width: 16, kind: "text" },
      { header: "Notes", width: 40, kind: "text" },
    ],
    openRows,
  );

  // ---- Completed trades -----------------------------------------------------
  const doneRows = [...tabs.completed]
    .sort((a, b) => (a.closedLot.sellDate < b.closedLot.sellDate ? -1 : a.closedLot.sellDate > b.closedLot.sellDate ? 1 : 0))
    .map(({ closedLot: l }) => {
      const buy = byId.get(l.buyExecutionId);
      const sell = byId.get(l.sellExecutionId);
      const notes = [buy?.notes && `Buy: ${buy.notes}`, sell?.notes && `Sell: ${sell.notes}`].filter(Boolean).join(" | ");
      return [
        l.symbol,
        isoToDate(l.buyDate),
        l.buyPrice,
        isoToDate(l.sellDate),
        l.sellPrice,
        l.qty,
        Math.round(l.buyPrice * l.qty * 100) / 100,
        Math.round(l.sellPrice * l.qty * 100) / 100,
        l.fees || null,
        l.pnlAbs,
        l.pnlPct / 100,
        l.holdingDays,
        l.rMultiple !== null ? Math.round(l.rMultiple * 100) / 100 : null,
        tagName(l.strategyTagId ?? sell?.strategy_tag_id ?? null),
        notes,
      ];
    });
  addTable(
    doneSheet,
    market,
    [
      { header: "Symbol", width: 16, kind: "text" },
      { header: "Buy date", width: 13, kind: "date" },
      { header: "Buy price", width: 13, kind: "price" },
      { header: "Sell date", width: 13, kind: "date" },
      { header: "Sell price", width: 13, kind: "price" },
      { header: "Qty", width: 9, kind: "qty" },
      { header: "Buy value", width: 15, kind: "money" },
      { header: "Sell value", width: 15, kind: "money" },
      { header: "Charges", width: 11, kind: "money" },
      { header: "Realised P&L", width: 15, kind: "signedMoney" },
      { header: "P&L %", width: 10, kind: "pct" },
      { header: "Days held", width: 9, kind: "int" },
      { header: "R-multiple", width: 10, kind: "num" },
      { header: "Strategy tag", width: 16, kind: "text" },
      { header: "Notes", width: 40, kind: "text" },
    ],
    doneRows,
  );

  // ---- Needs a fix (only when there are oversold sells) --------------------
  if (tabs.unmatched.length > 0) {
    const fix = wb.addWorksheet("Needs a fix", { properties: { tabColor: { argb: "FFC0392B" } } });
    addTable(
      fix,
      market,
      [
        { header: "Symbol", width: 16, kind: "text" },
        { header: "Sell date", width: 13, kind: "date" },
        { header: "Sell price", width: 13, kind: "price" },
        { header: "Qty not matched to a buy", width: 14, kind: "qty" },
        { header: "Charges", width: 11, kind: "money" },
        { header: "Notes", width: 40, kind: "text" },
      ],
      tabs.unmatched.map(({ execution: e, unmatchedQty }) => [e.symbol, isoToDate(e.date), e.price, unmatchedQty, e.fees || null, e.notes ?? ""]),
    );
  }

  // ---- Summary --------------------------------------------------------------
  const live = summariseLive(openLive);
  const cs = tabs.completedSummary;
  const completedCost = tabs.completed.reduce((s, r) => s + r.closedLot.buyPrice * r.closedLot.qty, 0);
  const completedFees = tabs.completed.reduce((s, r) => s + r.closedLot.fees, 0);
  const sortedByPnl = [...tabs.completed].sort((a, b) => b.closedLot.pnlAbs - a.closedLot.pnlAbs);
  const best = sortedByPnl[0]?.closedLot;
  const worst = sortedByPnl[sortedByPnl.length - 1]?.closedLot;
  const wins = tabs.completed.filter((r) => r.closedLot.pnlAbs > 0).length;

  summary.columns = [{ width: 40 }, { width: 20 }, { width: 14 }, { width: 14 }, { width: 14 }];
  const title = summary.addRow([`${market === "IN" ? "Indian" : "US"} Market Business - trades export`]);
  title.font = { bold: true, size: 16 };
  summary.mergeCells(1, 1, 1, 5);
  const when = summary.addRow([
    `Made ${input.generatedAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST · live prices from Yahoo${market === "IN" ? " (about 15 min delayed)" : ""}`,
  ]);
  when.font = { italic: true, color: { argb: "FF777777" } };
  summary.mergeCells(2, 1, 2, 5);
  summary.addRow([]);

  const money = "money";
  function section(name: string) {
    const r = summary.addRow([name]);
    r.font = { bold: true, color: { argb: "FFFFFFFF" } };
    r.fill = HEADER_FILL;
    summary.mergeCells(r.number, 1, r.number, 2);
  }
  function line(label: string, value: number | string | null, fmt?: string, signed = false) {
    const r = summary.addRow([label, value ?? "—"]);
    r.getCell(1).fill = TITLE_FILL;
    const c = r.getCell(2);
    c.alignment = { horizontal: "right" };
    if (fmt && typeof value === "number") c.numFmt = fmt === "money" ? moneyFormat(market, value) : fmt;
    if (signed && typeof value === "number") c.font = { bold: true, color: { argb: value < 0 ? RED : GREEN } };
  }

  section("Open positions");
  line("Positions", tabs.open.length, "0");
  line("Stocks", tabs.openSummary.symbols, "0");
  line("Invested (at buy price)", live.invested, money);
  line("Value now (live price)", live.currentValue, money);
  line("Unrealised P&L (before charges)", live.pnl, money, true);
  line("Unrealised P&L %", live.pnlPct !== null ? live.pnlPct / 100 : null, PCT, true);
  line("Today's change", live.dayChange, money, true);
  if (live.priced < live.total) line("Stocks without a live price", live.total - live.priced, "0");
  summary.addRow([]);

  section("Completed trades");
  line("Trades closed", cs.trades, "0");
  line("Winning trades", `${wins} of ${cs.trades}`);
  line("Realised P&L (after charges)", cs.realisedPnl, money, true);
  line("Realised % on cost", completedCost > 0 ? cs.realisedPnl / completedCost : null, PCT, true);
  line("Average return per trade", cs.avgReturnPct !== null ? cs.avgReturnPct / 100 : null, PCT, true);
  line("Average days held", cs.avgDays, "0");
  line("Charges paid", completedFees, money);
  if (best) line(`Best trade: ${best.symbol} (${best.sellDate})`, best.pnlAbs, money, true);
  if (worst && worst !== best) line(`Worst trade: ${worst.symbol} (${worst.sellDate})`, worst.pnlAbs, money, true);
  summary.addRow([]);

  // Realised P&L by stock
  const byStock = new Map<string, { trades: number; pnl: number; cost: number }>();
  for (const { closedLot: l } of tabs.completed) {
    const s = byStock.get(l.symbol) ?? { trades: 0, pnl: 0, cost: 0 };
    s.trades++;
    s.pnl += l.pnlAbs;
    s.cost += l.buyPrice * l.qty;
    byStock.set(l.symbol, s);
  }
  if (byStock.size > 0) {
    const h = summary.addRow(["Realised by stock", "Realised P&L", "Trades", "% on cost"]);
    h.font = { bold: true, color: { argb: "FFFFFFFF" } };
    h.fill = HEADER_FILL;
    for (const [sym, s] of [...byStock.entries()].sort((a, b) => b[1].pnl - a[1].pnl)) {
      const r = summary.addRow([sym, Math.round(s.pnl * 100) / 100, s.trades, s.cost > 0 ? s.pnl / s.cost : null]);
      r.getCell(2).numFmt = moneyFormat(market, s.pnl);
      r.getCell(2).font = { color: { argb: s.pnl < 0 ? RED : GREEN } };
      r.getCell(4).numFmt = PCT;
    }
  }

  return wb;
}
