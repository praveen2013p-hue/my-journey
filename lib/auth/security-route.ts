/** Small shared bits for the Settings > Security API routes (app/api/security/*). */

import { NextResponse } from "next/server";
import { getOptionalSession, type Session } from "./dal";
import { clientIp } from "./issue-session";
import { clearLoginFailuresShared, loginRetryAfterSecondsShared, recordLoginFailureShared } from "./login-throttle";

export async function requireSession(): Promise<Session | NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return session;
}

export async function readCode(request: Request): Promise<string> {
  const body = await request.json().catch(() => null);
  return typeof body?.code === "string" ? body.code.slice(0, 40) : "";
}

/**
 * Same lockout as sign-in, for code checks made from Settings (turn off,
 * new recovery codes), so they can't be used to guess codes either.
 */
export async function withCodeThrottle(
  request: Request,
  email: string,
  check: () => Promise<boolean>,
): Promise<NextResponse | null> {
  const ip = clientIp(request);
  const key = `two-step:${email}`;
  const retryAfter = await loginRetryAfterSecondsShared(ip, key);
  if (retryAfter > 0) return NextResponse.json({ error: "too_many_attempts", retryAfter }, { status: 429 });
  if (!(await check())) {
    await recordLoginFailureShared(ip, key);
    return NextResponse.json({ error: "wrong_code" }, { status: 403 });
  }
  await clearLoginFailuresShared(ip, key);
  return null;
}
