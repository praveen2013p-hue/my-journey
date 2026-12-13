import { describe, expect, it } from "vitest";
import type { SectorStock } from "./sector-compass";
import { leadersInStrongSectors, summarizeSectors, type SummaryRow } from "./sector-summary";

const stock = (ticker: string, mrs: number | null, fromScanner = true): SectorStock => ({
  ticker, exchange: "NSE", mrs, grade: "A", signal: "breakout", weekEnding: "2026-12-11", onWatchlist: false, fromScanner,
});
const row = (sector: string, quadrant: SummaryRow["quadrant"], rank: number, myStocks: SectorStock[] = []): SummaryRow => ({
  sector, kind: "sector", rank, mrs: 10 - rank, quadrant, myStocks,
});

describe("leadersInStrongSectors", () => {
  it("keeps scanner stocks with RS above zero in Leading/Improving sectors, strongest first, once each", () => {
    const rows = [
      row("Pharma", "leading", 1, [stock("AAA", 20), stock("BBB", -1), stock("WWW", 30, false)]),
      row("IT", "improving", 2, [stock("CCC", 40), stock("AAA", 20)]),
      row("Metal", "lagging", 3, [stock("DDD", 50)]),
    ];
    expect(leadersInStrongSectors(rows).map((x) => `${x.stock.ticker}:${x.sector}`)).toEqual(["CCC:IT", "AAA:Pharma"]);
  });
});

describe("summarizeSectors", () => {
  it("counts each box and writes a one-line headline", () => {
    const s = summarizeSectors([
      row("Pharma", "leading", 1, [stock("AAA", 5)]),
      row("Bank", "leading", 2),
      row("IT", "weakening", 3),
      row("Metal", "lagging", 4),
    ]);
    expect(s.counts).toEqual({ leading: 2, improving: 0, weakening: 1, lagging: 1 });
    expect(s.strongest).toBe("Pharma");
    expect(s.headline).toBe("Broad strength · 2 of 4 sectors leading · Pharma strongest · 1 of your stocks in strong sectors");
  });

  it("handles no data", () => {
    expect(summarizeSectors([]).headline).toBe("No sector readings yet");
  });
});
