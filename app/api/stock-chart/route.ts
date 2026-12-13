import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import type { Market } from "@/lib/db/schema-types";
import { listSymbolMappingsForTickers } from "@/lib/db/symbol-map";
import { resolveProviderSymbol, toYahooIndiaSymbol } from "@/lib/providers";
import { getCachedQuotes } from "@/lib/quotes-cache";
import { isChartRange, RANGE_CONFIG, type StockChartResponse } from "@/lib/stock-chart";
import { getStockCandles } from "@/lib/stock-history";

export const dynamic = "force-dynamic";

/** Candles + live quote for the in-site stock chart pop-up (Indian / US Market Business). */
export async function GET(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const market = searchParams.get("market");
  const symbol = (searchParams.get("symbol") ?? "").trim().toUpperCase();
  const range = searchParams.get("range") ?? "6M";
  if ((market !== "IN" && market !== "US") || !/^[A-Z0-9&._^=\-]{1,30}$/.test(symbol) || !isChartRange(range)) {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  const m = market as Market;
  let providerSymbol: string | null = null;
  try {
    const mappings = await listSymbolMappingsForTickers(m, [symbol]);
    providerSymbol = resolveProviderSymbol(m, mappings.get(symbol));
  } catch (err) {
    console.error("[stock-chart] symbol map lookup failed", err);
  }
  // No saved mapping yet: Yahoo's own naming is a good guess (SBIN -> SBIN.NS, AAPL -> AAPL).
  if (!providerSymbol) providerSymbol = m === "IN" ? toYahooIndiaSymbol(symbol) : symbol;

  const [{ candles, fetchedAt }, quotes] = await Promise.all([
    providerSymbol ? getStockCandles(m, providerSymbol, range) : Promise.resolve({ candles: [], fetchedAt: Math.floor(Date.now() / 1000) }),
    providerSymbol ? getCachedQuotes(m, [providerSymbol]) : Promise.resolve(new Map()),
  ]);
  const q = providerSymbol ? quotes.get(providerSymbol) : undefined;

  const body: StockChartResponse = {
    symbol,
    providerSymbol,
    range,
    interval: RANGE_CONFIG[range].interval,
    candles,
    quote: q ? { price: q.price, previousClose: q.previousClose, asOf: q.asOf, delayed: q.delayed } : null,
    fetchedAt,
  };
  return NextResponse.json(body, { headers: { "Cache-Control": "private, max-age=60" } });
}
