/**
 * Phase 1 stand-in for "Continue with Google" (DECISIONS.md). Only ever
 * signs in one of the two ALLOWED_EMAILS — never arbitrary input — so it
 * poses no more risk than the mock session scheme itself already does
 * before real Supabase Google OAuth replaces this file.
 *
 * Checks the shared access code (direct ask: "I want my data to be fully
 * secured and safe") before the email allow-list - without it, anyone who
 * finds this URL could sign in as either account with no credential at
 * all, since the allow-list only checks the email the client submits.
 */

import { NextResponse } from "next/server";
import { isAccessCodeValid } from "@/lib/auth/access-code";
import { isEmailAllowed } from "@/lib/auth/allowed-emails";
import { createSessionCookieValue, SESSION_COOKIE_MAX_AGE, SESSION_COOKIE_NAME } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const code = typeof body?.code === "string" ? body.code : "";

  if (!(await isAccessCodeValid(code))) {
    return NextResponse.json({ error: "invalid_code" }, { status: 403 });
  }

  if (!isEmailAllowed(email)) {
    return NextResponse.json({ error: "not_allowed" }, { status: 403 });
  }

  const cookieValue = await createSessionCookieValue(email);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_COOKIE_MAX_AGE,
  });
  return response;
}
