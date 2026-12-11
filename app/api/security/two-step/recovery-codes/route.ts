import { NextResponse } from "next/server";
import { readCode, requireSession, withCodeThrottle } from "@/lib/auth/security-route";
import { regenerateRecoveryCodes } from "@/lib/auth/two-step";

export const dynamic = "force-dynamic";

/** Replaces all recovery codes with ten new ones (old ones stop working). Needs a current code. */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const code = await readCode(request);
  let codes: string[] = [];
  const blocked = await withCodeThrottle(request, session.email, async () => {
    const r = await regenerateRecoveryCodes(session.email, code);
    if ("error" in r) return false;
    codes = r.recoveryCodes;
    return true;
  });
  if (blocked) return blocked;
  return NextResponse.json({ recoveryCodes: codes }, { headers: { "Cache-Control": "no-store" } });
}
