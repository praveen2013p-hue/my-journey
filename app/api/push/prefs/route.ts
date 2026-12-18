import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { updatePrefs } from "@/lib/db/push-subscriptions";
import { normalizePushPrefs } from "@/lib/push/prefs";

export const dynamic = "force-dynamic";

export async function PUT(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { endpoint?: unknown; prefs?: unknown } | null;
  if (typeof body?.endpoint !== "string") return NextResponse.json({ error: "invalid" }, { status: 400 });
  await updatePrefs(session.userId, body.endpoint, normalizePushPrefs(body.prefs));
  return NextResponse.json({ ok: true });
}
