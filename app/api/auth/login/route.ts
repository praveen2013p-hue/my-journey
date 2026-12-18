/**
 * Username + password sign-in (DECISIONS.md) - replaces the Phase 1 "pick
 * your email, type the shared access code" flow. Configured accounts come
 * from lib/auth/login-credentials.ts (LOGIN_USERS env var, index-matched
 * to ALLOWED_EMAILS); only ever signs in as one of those two accounts'
 * real emails, never arbitrary input.
 *
 * With two-step login on (lib/auth/two-step.ts) a correct password does
 * NOT sign in: it only sets a 5-minute "half-way" cookie and answers
 * { twoStep: true }; app/api/auth/two-step finishes with the 6-digit code.
 */

import { NextResponse } from "next/server";
import { clientIp, issueSession } from "@/lib/auth/issue-session";
import { verifyLoginCredentials } from "@/lib/auth/login-credentials";
import { clearLoginFailuresShared, loginRetryAfterSecondsShared, recordLoginFailureShared } from "@/lib/auth/login-throttle";
import { createMfaPendingCookieValue, MFA_PENDING_COOKIE_NAME, MFA_PENDING_COOKIE_PATH, MFA_PENDING_MAX_AGE } from "@/lib/auth/session";
import { isTwoStepRequired } from "@/lib/auth/two-step";
import { listPasskeys } from "@/lib/db/auth-security";

export const dynamic = "force-dynamic";

// Generous caps - only there so a huge body can't make scrypt chew on megabytes.
const MAX_USERNAME = 100;
const MAX_PASSWORD = 256;

export async function POST(request: Request): Promise<NextResponse> {
  const body = await request.json().catch(() => null);
  const username = typeof body?.username === "string" ? body.username.slice(0, MAX_USERNAME) : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const ip = clientIp(request);

  // Brute-force guard (lib/auth/login-throttle.ts): too many wrong tries
  // from this IP or for this username pauses sign-in for a while.
  const retryAfter = await loginRetryAfterSecondsShared(ip, username);
  if (retryAfter > 0) {
    return NextResponse.json(
      { error: "too_many_attempts", retryAfter },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }

  const email = password.length <= MAX_PASSWORD ? await verifyLoginCredentials(username, password) : null;
  if (!email) {
    await recordLoginFailureShared(ip, username);
    return NextResponse.json({ error: "invalid_credentials" }, { status: 403 });
  }
  await clearLoginFailuresShared(ip, username);

  if (await isTwoStepRequired(email)) {
    const passkey = (await listPasskeys(email)).length > 0; // phone fingerprint/face offered as an extra
    const response = NextResponse.json({ twoStep: true, passkey });
    response.cookies.set(MFA_PENDING_COOKIE_NAME, await createMfaPendingCookieValue(email), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: MFA_PENDING_COOKIE_PATH,
      maxAge: MFA_PENDING_MAX_AGE,
    });
    return response;
  }

  const response = NextResponse.json({ ok: true });
  await issueSession(request, response, email, false);
  return response;
}
