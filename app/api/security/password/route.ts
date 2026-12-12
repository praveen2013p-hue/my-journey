/**
 * Settings > Security "Change password". Needs the current password (and,
 * with two-step on, a code), so an unlocked laptop left open isn't enough.
 * Afterwards every OTHER device is signed out. Same lockout counter as
 * sign-in, so this can't be used to guess the current password.
 */

import { NextResponse } from "next/server";
import { clientIp } from "@/lib/auth/issue-session";
import { verifyPasswordForEmail } from "@/lib/auth/login-credentials";
import { clearLoginFailuresShared, loginRetryAfterSecondsShared, recordLoginFailureShared } from "@/lib/auth/login-throttle";
import { hashPassword } from "@/lib/auth/password";
import { requireSession } from "@/lib/auth/security-route";
import { checkTwoStepCode, isTwoStepRequired } from "@/lib/auth/two-step";
import { isLoginSecurityAvailable, revokeOtherAuthSessions, setPasswordOverride } from "@/lib/db/auth-security";

export const dynamic = "force-dynamic";

const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 256;

export async function POST(request: Request): Promise<NextResponse> {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  if (!(await isLoginSecurityAvailable())) return NextResponse.json({ error: "not_available" }, { status: 409 });

  const body = await request.json().catch(() => null);
  const current = typeof body?.currentPassword === "string" ? body.currentPassword : "";
  const next = typeof body?.newPassword === "string" ? body.newPassword : "";
  const code = typeof body?.code === "string" ? body.code.slice(0, 40) : "";

  const ip = clientIp(request);
  const key = `change-password:${session.email}`;
  const retryAfter = await loginRetryAfterSecondsShared(ip, key);
  if (retryAfter > 0) return NextResponse.json({ error: "too_many_attempts", retryAfter }, { status: 429 });

  if (next.length < MIN_PASSWORD_LENGTH || next.length > MAX_PASSWORD_LENGTH) {
    return NextResponse.json({ error: "too_short" }, { status: 400 });
  }
  if (next === current) return NextResponse.json({ error: "same_password" }, { status: 400 });

  if (current.length > MAX_PASSWORD_LENGTH || !(await verifyPasswordForEmail(session.email, current))) {
    await recordLoginFailureShared(ip, key);
    return NextResponse.json({ error: "wrong_password" }, { status: 403 });
  }
  if (await isTwoStepRequired(session.email)) {
    const check = await checkTwoStepCode(session.email, code);
    if (!check.ok) {
      await recordLoginFailureShared(ip, key);
      return NextResponse.json({ error: "wrong_code" }, { status: 403 });
    }
  }
  await clearLoginFailuresShared(ip, key);

  await setPasswordOverride(session.email, await hashPassword(next));
  const signedOut = await revokeOtherAuthSessions(session.email, session.sessionId);
  return NextResponse.json({ ok: true, signedOut });
}
