/**
 * Second half of sign-in when two-step login is on: the password step
 * (app/api/auth/login) left a signed 5-minute cookie naming the account;
 * this checks the 6-digit app code (or a recovery code) and only then
 * issues the real session. Wrong codes count toward the same lockout as
 * wrong passwords.
 */

import { NextResponse } from "next/server";
import { clientIp, issueSession } from "@/lib/auth/issue-session";
import { clearLoginFailuresShared, loginRetryAfterSecondsShared, recordLoginFailureShared } from "@/lib/auth/login-throttle";
import { MFA_PENDING_COOKIE_NAME, verifyMfaPendingCookieValue } from "@/lib/auth/session";
import { checkTwoStepCode } from "@/lib/auth/two-step";

export const dynamic = "force-dynamic";

function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return undefined;
}

export async function POST(request: Request): Promise<NextResponse> {
  const pending = await verifyMfaPendingCookieValue(readCookie(request, MFA_PENDING_COOKIE_NAME));
  if (!pending) {
    return NextResponse.json({ error: "expired" }, { status: 401 });
  }
  const ip = clientIp(request);
  const throttleKey = `two-step:${pending.email}`;
  const retryAfter = await loginRetryAfterSecondsShared(ip, throttleKey);
  if (retryAfter > 0) {
    return NextResponse.json(
      { error: "too_many_attempts", retryAfter },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }

  const body = await request.json().catch(() => null);
  const code = typeof body?.code === "string" ? body.code.slice(0, 40) : "";
  const result = await checkTwoStepCode(pending.email, code);
  if (!result.ok) {
    await recordLoginFailureShared(ip, throttleKey);
    return NextResponse.json({ error: "wrong_code" }, { status: 403 });
  }
  await clearLoginFailuresShared(ip, throttleKey);

  const response = NextResponse.json({
    ok: true,
    usedRecoveryCode: result.usedRecoveryCode,
    recoveryCodesLeft: result.recoveryCodesLeft,
  });
  await issueSession(request, response, pending.email, true);
  return response;
}
