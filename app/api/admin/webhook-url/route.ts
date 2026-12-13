import { NextResponse } from "next/server";
import { isOwnerEmail } from "@/lib/auth/allowed-emails";
import { getOptionalSession } from "@/lib/auth/dal";

export const dynamic = "force-dynamic";

/**
 * Owner-only: the full TradingView webhook URL including ?secret=, so the
 * TV Alerts page can put it on the clipboard for pasting into TradingView
 * without the secret ever being shown on screen or written in chat.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session || !isOwnerEmail(session.email)) {
    return NextResponse.json({ error: "not allowed" }, { status: 403 });
  }
  const secret = process.env.WEBHOOK_SECRET ?? "";
  if (!secret) return NextResponse.json({ error: "WEBHOOK_SECRET is not set" }, { status: 400 });
  const origin = new URL(request.url).origin;
  const url = `${origin}/api/webhooks/tradingview?secret=${encodeURIComponent(secret)}`;
  return NextResponse.json({ url }, { headers: { "Cache-Control": "no-store" } });
}
