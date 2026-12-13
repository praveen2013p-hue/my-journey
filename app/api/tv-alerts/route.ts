import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { listTvInboxAlerts } from "@/lib/db/alerts";
import { toTvInboxItem } from "@/lib/tv-inbox";

export const dynamic = "force-dynamic";

/** The TV Alerts inbox, newest first - polled by the page while it's open. */
export async function GET(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limitParam = Number(new URL(request.url).searchParams.get("limit") ?? "100");
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(Math.trunc(limitParam), 1), 300) : 100;
  const rows = await listTvInboxAlerts(limit);
  return NextResponse.json({ items: rows.map(toTvInboxItem) }, { headers: { "Cache-Control": "no-store" } });
}
