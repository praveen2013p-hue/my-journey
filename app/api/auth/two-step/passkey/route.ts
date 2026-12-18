/**
 * Fingerprint/face as the SECOND step of sign-in (after the password, same
 * half-way cookie as the 6-digit code). Shares the code lockout counter.
 *  POST { step: "options" } -> WebAuthn options (404 when no phone key saved)
 *  POST { step: "verify", response } -> issues the real session
 */

import { NextResponse } from "next/server";
import { clientIp, issueSession } from "@/lib/auth/issue-session";
import { clearLoginFailuresShared, loginRetryAfterSecondsShared, recordLoginFailureShared } from "@/lib/auth/login-throttle";
import { finishLogin, makeLoginOptions } from "@/lib/auth/passkeys";
import {
  MFA_PENDING_COOKIE_NAME,
  PASSKEY_CHALLENGE_COOKIE,
  PASSKEY_CHALLENGE_MAX_AGE,
  createPasskeyChallengeCookieValue,
  verifyMfaPendingCookieValue,
  verifyPasskeyChallengeCookieValue,
} from "@/lib/auth/session";
import { isTwoStepRequired } from "@/lib/auth/two-step";

export const dynamic = "force-dynamic";

function readCookie(request: Request, name: string): string | undefined {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return undefined;
}

export async function POST(request: Request): Promise<NextResponse> {
  const pending = await verifyMfaPendingCookieValue(readCookie(request, MFA_PENDING_COOKIE_NAME));
  if (!pending) return NextResponse.json({ error: "expired" }, { status: 401 });
  // Lives under /api/auth/two-step so the browser sends the half-way cookie (its cookie path).
  const ip = clientIp(request);
  const throttleKey = `two-step:${pending.email}`;
  const retryAfter = await loginRetryAfterSecondsShared(ip, throttleKey);
  if (retryAfter > 0) {
    return NextResponse.json({ error: "too_many_attempts", retryAfter }, { status: 429, headers: { "Retry-After": String(retryAfter) } });
  }
  if (!(await isTwoStepRequired(pending.email))) return NextResponse.json({ error: "expired" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (body?.step === "options") {
    const options = await makeLoginOptions(request, pending.email);
    if (!options) return NextResponse.json({ error: "no_passkey" }, { status: 404 });
    const res = NextResponse.json({ options });
    res.cookies.set(PASSKEY_CHALLENGE_COOKIE, await createPasskeyChallengeCookieValue("login", pending.email, options.challenge), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/api/auth/two-step/passkey",
      maxAge: PASSKEY_CHALLENGE_MAX_AGE,
    });
    return res;
  }
  if (body?.step === "verify") {
    const ch = await verifyPasskeyChallengeCookieValue(readCookie(request, PASSKEY_CHALLENGE_COOKIE), "login");
    if (!ch || ch.email !== pending.email) return NextResponse.json({ error: "expired" }, { status: 401 });
    const ok = body.response && (await finishLogin(request, pending.email, ch.challenge, body.response));
    if (!ok) {
      await recordLoginFailureShared(ip, throttleKey);
      return NextResponse.json({ error: "passkey_failed" }, { status: 403 });
    }
    await clearLoginFailuresShared(ip, throttleKey);
    const res = NextResponse.json({ ok: true });
    await issueSession(request, res, pending.email, true);
    res.cookies.set(PASSKEY_CHALLENGE_COOKIE, "", { path: "/api/auth/two-step/passkey", maxAge: 0 });
    return res;
  }
  return NextResponse.json({ error: "bad_request" }, { status: 400 });
}
