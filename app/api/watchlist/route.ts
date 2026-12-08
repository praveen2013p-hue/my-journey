import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import type { Market } from "@/lib/db/schema-types";
import { addToWatchlist, listWatchlist } from "@/lib/db/watchlist";

export const dynamic = "force-dynamic";

const VALID_MARKETS: Market[] = ["IN", "US"];

export async function GET(): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const items = await listWatchlist(session.userId);
  return NextResponse.json({ items });
}

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const market = body?.market;
  const ticker = typeof body?.ticker === "string" ? body.ticker.trim() : "";
  const exchange = typeof body?.exchange === "string" ? body.exchange.trim() : "";

  if (!(VALID_MARKETS as string[]).includes(market) || !ticker) {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  await addToWatchlist(session.userId, {
    market: market as Market,
    ticker,
    exchange,
    sector: typeof body?.sector === "string" ? body.sector : null,
    industry: typeof body?.industry === "string" ? body.industry : null,
  });
  return NextResponse.json({ ok: true }, { status: 201 });
}
