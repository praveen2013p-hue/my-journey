import { NextResponse } from "next/server";
import { readCode, requireSession, withCodeThrottle } from "@/lib/auth/security-route";
import { disableTwoStep } from "@/lib/auth/two-step";

export const dynamic = "force-dynamic";

/** Turning two-step off needs a current code or a recovery code. */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const code = await readCode(request);
  const blocked = await withCodeThrottle(request, session.email, async () => (await disableTwoStep(session.email, code)).ok);
  if (blocked) return blocked;
  return NextResponse.json({ ok: true });
}
