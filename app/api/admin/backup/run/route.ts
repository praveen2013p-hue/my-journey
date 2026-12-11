import { NextResponse } from "next/server";
import { isOwnerEmail } from "@/lib/auth/allowed-emails";
import { getOptionalSession } from "@/lib/auth/dal";
import { runBackup } from "@/lib/backup/run";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Settings > Maintenance "Back up now" (owner only). */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session || !isOwnerEmail(session.email)) return NextResponse.redirect(new URL("/login", request.url), { status: 303 });
  const result = await runBackup();
  const url = new URL("/settings", request.url);
  url.searchParams.set("backup", result.ok ? "ok" : "error");
  url.hash = "maintenance";
  return NextResponse.redirect(url, { status: 303 });
}
