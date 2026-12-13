import { NextResponse } from "next/server";
import { isOwnerEmail } from "@/lib/auth/allowed-emails";
import { getOptionalSession } from "@/lib/auth/dal";
import { replayFailedAlerts } from "@/lib/webhook/process";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Owner-only: Settings -> Alert health -> "Replay failed alerts" (BRIEF.md §17.1). */
export async function POST(): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session || !isOwnerEmail(session.email)) {
    return NextResponse.json({ error: "not allowed" }, { status: 403 });
  }
  const result = await replayFailedAlerts();
  return NextResponse.json(result);
}
