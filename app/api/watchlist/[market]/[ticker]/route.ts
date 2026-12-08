import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import type { Market } from "@/lib/db/schema-types";
import { removeFromWatchlist } from "@/lib/db/watchlist";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ market: string; ticker: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { market, ticker } = await params;
  if (market !== "IN" && market !== "US") {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  await removeFromWatchlist(session.userId, market as Market, decodeURIComponent(ticker));
  return NextResponse.json({ ok: true });
}
