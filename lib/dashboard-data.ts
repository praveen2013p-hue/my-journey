/**
 * Server-side data for the Dashboard's sector widgets: the focus-starred
 * sectors (Stage 2 + RS improving) from both markets, strongest first.
 * (The weekly breakout/pullback trigger counts went with those pages,
 * Dec 2026.)
 */

import type { Market } from "./db/schema-types";
import { getSectorsPageData } from "./sectors-page-data";

export interface TopSector {
  market: Market;
  sector: string;
  mrs: number | null;
}

export interface DashboardData {
  topSectors: TopSector[];
}

export async function getDashboardData(): Promise<DashboardData> {
  const [india, us] = await Promise.all([getSectorsPageData("IN"), getSectorsPageData("US")]);
  const topSectors = [
    ...india.rows.filter((r) => r.isFocus).map((r) => ({ market: "IN" as Market, sector: r.sector, mrs: r.mrs })),
    ...us.rows.filter((r) => r.isFocus).map((r) => ({ market: "US" as Market, sector: r.sector, mrs: r.mrs })),
  ]
    .sort((a, b) => (b.mrs ?? -Infinity) - (a.mrs ?? -Infinity))
    .slice(0, 8);
  return { topSectors };
}
