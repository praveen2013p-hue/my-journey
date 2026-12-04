/**
 * Parses TradingView's stock-screener CSV export (Symbol, Description,
 * Sector, plus other columns this app ignores) and turns it into
 * sector -> ticker lists ready for `replaceConstituents`, applying the
 * best-effort crosswalk in lib/sector-crosswalk.ts.
 *
 * Handles the two duplicate shapes a real export like this contains:
 * - Exact duplicate rows (the same symbol listed twice - e.g. an NSE and
 *   a BSE listing that TradingView already resolved to one symbol) -
 *   plain dedup by Symbol.
 * - The same company under two *different* symbol spellings (TradingView
 *   escapes "&" as "_" for one listing - e.g. "M&M" / "M_M", both
 *   "Mahindra & Mahindra Ltd.") - deduped by Description, preferring the
 *   symbol that actually contains "&" (the real NSE ticker) over any
 *   "_"-escaped or ".RR"/".E1"-suffixed variant.
 */

import { parseCsv } from "./csv";
import { mapTradingViewStockToAppSectors } from "./sector-crosswalk";

export interface ParsedTradingViewStock {
  symbol: string;
  description: string;
  sector: string;
}

/** Lower is more canonical - a plain ticker beats a "_"-escaped one, which beats a "."-suffixed variant. */
function canonicalScore(symbol: string): number {
  if (symbol.includes(".")) return 2;
  if (symbol.includes("_")) return 1;
  return 0;
}

export function parseTradingViewStockCsv(text: string): ParsedTradingViewStock[] {
  const rows = parseCsv(text);
  if (rows.length === 0) return [];

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const symbolIdx = header.indexOf("symbol");
  const descriptionIdx = header.indexOf("description");
  const sectorIdx = header.indexOf("sector");
  if (symbolIdx === -1 || descriptionIdx === -1 || sectorIdx === -1) return [];

  const parsed: ParsedTradingViewStock[] = [];
  for (const row of rows.slice(1)) {
    const symbol = row[symbolIdx]?.trim();
    const description = row[descriptionIdx]?.trim();
    const sector = row[sectorIdx]?.trim() ?? "";
    if (!symbol || !description) continue;
    parsed.push({ symbol, description, sector });
  }
  return parsed;
}

/** Drops exact-duplicate symbols, then resolves same-company/different-symbol duplicates to one canonical row. */
export function dedupeTradingViewStocks(stocks: ParsedTradingViewStock[]): ParsedTradingViewStock[] {
  const bySymbol = new Map<string, ParsedTradingViewStock>();
  for (const stock of stocks) bySymbol.set(stock.symbol, stock);

  const byDescription = new Map<string, ParsedTradingViewStock>();
  for (const stock of bySymbol.values()) {
    const existing = byDescription.get(stock.description);
    if (!existing || canonicalScore(stock.symbol) < canonicalScore(existing.symbol)) {
      byDescription.set(stock.description, stock);
    }
  }
  return Array.from(byDescription.values());
}

export interface TradingViewImportSummary {
  bySector: Map<string, string[]>;
  totalStocksParsed: number;
  totalStocksDeduped: number;
  unmappedCount: number;
}

export function buildSectorConstituentsFromCsv(text: string): TradingViewImportSummary {
  const parsed = parseTradingViewStockCsv(text);
  const deduped = dedupeTradingViewStocks(parsed);

  const bySector = new Map<string, string[]>();
  let unmappedCount = 0;
  for (const stock of deduped) {
    const sectors = mapTradingViewStockToAppSectors(stock.sector, stock.description);
    if (sectors.length === 0) {
      unmappedCount += 1;
      continue;
    }
    for (const sector of sectors) {
      const list = bySector.get(sector) ?? [];
      list.push(stock.symbol);
      bySector.set(sector, list);
    }
  }

  return {
    bySector,
    totalStocksParsed: parsed.length,
    totalStocksDeduped: deduped.length,
    unmappedCount,
  };
}
