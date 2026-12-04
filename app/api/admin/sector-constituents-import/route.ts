import { NextResponse } from "next/server";
import { isOwnerEmail } from "@/lib/auth/allowed-emails";
import { getOptionalSession } from "@/lib/auth/dal";
import { replaceConstituents } from "@/lib/db/sector-constituents";
import { buildSectorConstituentsFromCsv } from "@/lib/tradingview-stock-import";

export const dynamic = "force-dynamic";
// Up to 28 sector writes after parsing a multi-thousand-row CSV - same
// headroom reasoning as the sector-backfill route.
export const maxDuration = 60;

/**
 * Owner-only admin action: one big TradingView stock-screener CSV export,
 * auto-split across every India sector it touches via the crosswalk in
 * lib/sector-crosswalk.ts. Replaces each touched sector's whole
 * constituent list - same "CSV is the new source of truth" rule as the
 * existing per-sector upload (lib/db/sector-constituents.ts), just for
 * many sectors from one upload instead of one at a time. Never throws
 * past the handler - any failure just redirects back with an error flag.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  const settingsUrl = new URL("/settings", request.url);

  if (!session || !isOwnerEmail(session.email)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    settingsUrl.searchParams.set("stockImport", "error");
    return NextResponse.redirect(settingsUrl, { status: 303 });
  }

  try {
    const text = await file.text();
    const { bySector, totalStocksParsed, totalStocksDeduped, unmappedCount } = buildSectorConstituentsFromCsv(text);
    for (const [sector, tickers] of bySector) {
      await replaceConstituents("IN", sector, tickers);
    }
    settingsUrl.searchParams.set(
      "stockImport",
      `${bySector.size}:${totalStocksDeduped}:${totalStocksParsed}:${unmappedCount}`,
    );
  } catch (err) {
    console.error("[sector constituents import] failed", err);
    settingsUrl.searchParams.set("stockImport", "error");
  }

  return NextResponse.redirect(settingsUrl, { status: 303 });
}
