/**
 * Unlocks full vault numbers for 10 minutes (audit, Dec 2026). Needs a
 * fresh two-step code, or the password when two-step is off - so a phone
 * left unlocked on the table can't show policy or account numbers.
 * Same brute-force lockout as sign-in.
 */

import { NextResponse } from "next/server";
import { requireSession, withCodeThrottle } from "@/lib/auth/security-route";
import { checkTwoStepCode, isTwoStepRequired } from "@/lib/auth/two-step";
import { verifyPasswordForEmail } from "@/lib/auth/login-credentials";
import { createVaultUnlockCookieValue, VAULT_UNLOCK_COOKIE_NAME, VAULT_UNLOCK_MAX_AGE } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** What the unlock box should ask for. */
export async function GET(): Promise<NextResponse> {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  return NextResponse.json({ method: (await isTwoStepRequired(session.email)) ? "code" : "password" });
}

export async function POST(request: Request): Promise<NextResponse> {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const body = await request.json().catch(() => null);
  const secret = typeof body?.secret === "string" ? body.secret.slice(0, 200) : "";
  const useCode = await isTwoStepRequired(session.email);

  const refused = await withCodeThrottle(request, `vault:${session.email}`, async () =>
    useCode ? (await checkTwoStepCode(session.email, secret.trim())).ok : verifyPasswordForEmail(session.email, secret),
  );
  if (refused) return refused;

  const response = NextResponse.json({ ok: true, minutes: VAULT_UNLOCK_MAX_AGE / 60 });
  response.cookies.set(VAULT_UNLOCK_COOKIE_NAME, await createVaultUnlockCookieValue(session.email, session.sessionId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/vault",
    maxAge: VAULT_UNLOCK_MAX_AGE,
  });
  return response;
}
