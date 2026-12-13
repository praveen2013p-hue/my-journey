import { NextResponse } from "next/server";
import { isEmailAllowed } from "@/lib/auth/allowed-emails";
import { getOptionalSession } from "@/lib/auth/dal";

export const dynamic = "force-dynamic";

/** Which TradingView alert the URL is for. Only a label: every alert goes to the same handler. */
const KINDS = new Set(["sector", "stocks"]);

/**
 * Both signed-in accounts (Dec 2026: Praveen counts both as owners of the
 * alerts): the full TradingView webhook URL including ?secret=, so
 * Settings > Alert health and the TV Alerts page can copy it for pasting into
 * TradingView. `?for=sector|stocks` adds a matching label to the URL so the
 * two alerts are easy to tell apart; the webhook ignores it.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session || !isEmailAllowed(session.email)) {
    return NextResponse.json({ error: "not allowed" }, { status: 403 });
  }
  const secret = process.env.WEBHOOK_SECRET ?? "";
  if (!secret) return NextResponse.json({ error: "WEBHOOK_SECRET is not set" }, { status: 400 });
  const reqUrl = new URL(request.url);
  const kind = reqUrl.searchParams.get("for") ?? "";
  const label = KINDS.has(kind) ? `for=${kind}&` : "";
  const url = `${reqUrl.origin}/api/webhooks/tradingview?${label}secret=${encodeURIComponent(secret)}`;
  return NextResponse.json({ url }, { headers: { "Cache-Control": "no-store" } });
}
