import { NextResponse } from "next/server";
import { readCode, requireSession, withCodeThrottle } from "@/lib/auth/security-route";
import { confirmTwoStepSetup } from "@/lib/auth/two-step";

export const dynamic = "force-dynamic";

/** First correct code from the app turns two-step ON and returns the recovery codes (only time they are shown). */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const code = await readCode(request);
  let recoveryCodes: string[] = [];
  let otherError: string | null = null;
  const blocked = await withCodeThrottle(request, session.email, async () => {
    const result = await confirmTwoStepSetup(session.email, code);
    if (!("error" in result)) {
      recoveryCodes = result.recoveryCodes;
      return true;
    }
    if (result.error === "wrong_code") return false;
    otherError = result.error;
    return true;
  });
  if (blocked) return blocked;
  if (otherError) return NextResponse.json({ error: otherError }, { status: 409 });
  return NextResponse.json({ recoveryCodes }, { headers: { "Cache-Control": "no-store" } });
}
