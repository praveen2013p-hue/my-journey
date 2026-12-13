import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { getCapitalTrackerPageData } from "@/lib/capital-tracker-data";
import { listStrategyTags } from "@/lib/db/strategy-tags";
import type { LiveQuote } from "@/lib/live-pnl";
import { getCachedQuotes } from "@/lib/quotes-cache";
import { buildTradesWorkbook } from "@/lib/trades-workbook";

export const dynamic = "force-dynamic";

/** GET /api/export/market-trades?market=IN - the "Export to Excel" button on Indian / US Market Business. */
export async function GET(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const market = new URL(request.url).searchParams.get("market");
  if (market !== "IN" && market !== "US") return NextResponse.json({ error: "invalid_market" }, { status: 400 });

  const [data, tags] = await Promise.all([getCapitalTrackerPageData(session.userId, market), listStrategyTags(session.userId)]);

  // Live prices for what's still open - same cache the page uses. A failed
  // price source still gives a file, just without the live columns filled.
  const quotesBySymbol = new Map<string, LiveQuote>();
  const tickers = data.positions.filter((p) => p.providerSymbol);
  if (tickers.length > 0) {
    try {
      const quotes = await getCachedQuotes(market, tickers.map((p) => p.providerSymbol!));
      for (const p of tickers) {
        const q = quotes.get(p.providerSymbol!);
        if (q) quotesBySymbol.set(p.symbol, q);
      }
    } catch {
      // keep going without live prices
    }
  }

  const now = new Date();
  const wb = buildTradesWorkbook({
    market,
    executions: data.executions,
    closedLots: data.closedLots,
    openLots: data.openLots,
    unmatchedSells: data.unmatchedSells,
    tagNamesById: new Map(tags.map((t) => [t.id, t.name])),
    quotesBySymbol,
    todayIso: now.toISOString().slice(0, 10),
    generatedAt: now,
  });
  const buffer = await wb.xlsx.writeBuffer();
  const stamp = now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const filename = `${market === "IN" ? "indian" : "us"}-market-trades-${stamp}.xlsx`;
  return new NextResponse(new Blob([new Uint8Array(buffer as ArrayBuffer)]), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
