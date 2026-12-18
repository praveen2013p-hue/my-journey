/**
 * Adding a phone key (Settings > Security). Two steps, both need the
 * signed-in session AND a current authenticator-app code, so a borrowed
 * unlocked laptop can't enrol its own fingerprint.
 *  POST { step: "options", code }            -> WebAuthn options
 *  POST { step: "verify", response, label } -> saves the key
 */

import { NextResponse } from "next/server";
import { PASSKEY_CHALLENGE_COOKIE, PASSKEY_CHALLENGE_MAX_AGE, createPasskeyChallengeCookieValue, verifyPasskeyChallengeCookieValue } from "@/lib/auth/session";
import { readCode, requireSession, withCodeThrottle } from "@/lib/auth/security-route";
import { finishRegistration, makeRegistrationOptions } from "@/lib/auth/passkeys";
import { checkTwoStepCode, getTwoStepStatus } from "@/lib/auth/two-step";

export const dynamic = "force-dynamic";

function readCookie(request: Request, name: string): string | undefined {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return undefined;
}

export async function POST(request: Request): Promise<NextResponse> {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const body = await request.clone().json().catch(() => null);
  const step = body?.step;
  const code = await readCode(request.clone());

  if (!(await getTwoStepStatus(session.email)).enabled) {
    return NextResponse.json({ error: "needs_two_step" }, { status: 400 });
  }
  if (step === "options") {
    // A recovery code would be used up by this check, so only app codes count here.
    // (The "verify" step needs no second code: it only works with the signed
    // challenge cookie this step hands out, and a code can't be reused anyway.)
    const blocked = await withCodeThrottle(request, session.email, async () => /^\d{6}$/.test(code) && (await checkTwoStepCode(session.email, code)).ok);
    if (blocked) return blocked;
    const options = await makeRegistrationOptions(request, session.email);
    const res = NextResponse.json({ options });
    res.cookies.set(PASSKEY_CHALLENGE_COOKIE, await createPasskeyChallengeCookieValue("register", session.email, options.challenge), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/api/security/passkeys/register",
      maxAge: PASSKEY_CHALLENGE_MAX_AGE,
    });
    return res;
  }
  if (step === "verify") {
    const ch = await verifyPasskeyChallengeCookieValue(readCookie(request, PASSKEY_CHALLENGE_COOKIE), "register");
    if (!ch || ch.email !== session.email) return NextResponse.json({ error: "expired" }, { status: 400 });
    const label = typeof body?.label === "string" ? body.label : "";
    const ok = body?.response && (await finishRegistration(request, session.email, ch.challenge, body.response, label));
    if (!ok) return NextResponse.json({ error: "failed" }, { status: 400 });
    const res = NextResponse.json({ ok: true });
    res.cookies.set(PASSKEY_CHALLENGE_COOKIE, "", { path: "/api/security/passkeys/register", maxAge: 0 });
    return res;
  }
  return NextResponse.json({ error: "bad_request" }, { status: 400 });
}
