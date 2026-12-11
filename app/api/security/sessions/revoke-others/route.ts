import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/security-route";
import { revokeOtherAuthSessions } from "@/lib/db/auth-security";

export const dynamic = "force-dynamic";

/** "Sign out everywhere else" - every session of yours except this one. */
export async function POST(): Promise<NextResponse> {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const count = await revokeOtherAuthSessions(session.email, session.sessionId);
  return NextResponse.json({ ok: true, count });
}
