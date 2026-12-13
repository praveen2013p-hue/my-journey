import { QUADRANT_ORDER, type CompassQuadrant, type SectorStock } from "./sector-compass";

/** The few fields of a Sectors page row that the summary needs. */
export interface SummaryRow {
  sector: string;
  kind: "sector" | "industry";
  rank: number | null;
  mrs: number | null;
  quadrant: CompassQuadrant | null;
  myStocks: SectorStock[];
}

export interface StrongSectorStock {
  stock: SectorStock;
  sector: string;
}

/**
 * "Leaders in strong sectors": the user's scanner stocks with RS above
 * zero that sit in a Leading or Improving sector, strongest first, each
 * ticker once (under its first strong sector).
 */
export function leadersInStrongSectors(rows: SummaryRow[]): StrongSectorStock[] {
  const seen = new Set<string>();
  const out: StrongSectorStock[] = [];
  for (const r of rows) {
    if (r.kind !== "sector" || (r.quadrant !== "leading" && r.quadrant !== "improving")) continue;
    for (const s of r.myStocks) {
      if (!s.fromScanner || s.mrs === null || s.mrs <= 0 || seen.has(s.ticker)) continue;
      seen.add(s.ticker);
      out.push({ stock: s, sector: r.sector });
    }
  }
  return out.sort((a, b) => (b.stock.mrs ?? 0) - (a.stock.mrs ?? 0));
}

export interface SectorSummary {
  counts: Record<CompassQuadrant, number>;
  /** Strongest sector by RS rank (rank 1), or by RS when no rank is saved. */
  strongest: string | null;
  /** Sectors with a quadrant (the ones the compass shows). */
  total: number;
  leaderStocks: number;
  /** One plain sentence for the top of the page. */
  headline: string;
}

export function summarizeSectors(rows: SummaryRow[]): SectorSummary {
  const sectors = rows.filter((r) => r.kind === "sector" && r.quadrant !== null);
  const counts = Object.fromEntries(QUADRANT_ORDER.map((q) => [q, 0])) as Record<CompassQuadrant, number>;
  for (const r of sectors) counts[r.quadrant!]++;
  const ranked = [...sectors].sort(
    (a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || (b.mrs ?? -Infinity) - (a.mrs ?? -Infinity),
  );
  const strongest = ranked[0]?.sector ?? null;
  // The headline names the leader; "of your stocks" counts the Leaders tab list.
  const leaderStocks = leadersInStrongSectors(rows).length;

  const half = sectors.length / 2;
  const turningUp = counts.leading + counts.improving;
  const beatingMarket = counts.leading + counts.weakening;
  let mood: string;
  if (sectors.length === 0) mood = "No sector readings yet";
  else if (counts.leading >= half) mood = "Broad strength";
  else if (turningUp >= half) mood = "Strength is spreading";
  else if (counts.lagging >= half) mood = "A weak market, be choosy";
  else if (beatingMarket >= half) mood = "Strong but cooling";
  else mood = "A mixed market";

  const parts = [mood];
  if (sectors.length > 0) parts.push(`${counts.leading} of ${sectors.length} sectors leading`);
  if (strongest) parts.push(`${strongest} strongest`);
  if (sectors.length > 0) parts.push(`${leaderStocks} of your stocks in strong sectors`);
  return { counts, strongest, total: sectors.length, leaderStocks, headline: parts.join(" · ") };
}
