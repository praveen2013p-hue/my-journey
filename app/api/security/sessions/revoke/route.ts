import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/security-route";
import { revokeAuthSession } from "@/lib/db/auth-security";

export const dynamic = "force-dynamic";

/** Signs out one of your own sessions (another device). */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "bad_id" }, { status: 400 });
  await revokeAuthSession(id, session.email);
  return NextResponse.json({ ok: true, signedOutSelf: id === session.sessionId });
}
