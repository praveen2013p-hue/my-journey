/**
 * Username + password sign-in (DECISIONS.md) - replaces the Phase 1 "pick
 * your email, type the shared access code" flow. Configured accounts come
 * from lib/auth/login-credentials.ts (LOGIN_USERS env var, index-matched
 * to ALLOWED_EMAILS); only ever signs in as one of those two accounts'
 * real emails, never arbitrary input.
 */

import { NextResponse } from "next/server";
import { verifyLoginCredentials } from "@/lib/auth/login-credentials";
import { createSessionCookieValue, SESSION_COOKIE_MAX_AGE, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { resolveSupabaseUserId } from "@/lib/auth/supabase-user-id";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  const body = await request.json().catch(() => null);
  const username = typeof body?.username === "string" ? body.username : "";
  const password = typeof body?.password === "string" ? body.password : "";

  const email = await verifyLoginCredentials(username, password);
  if (!email) {
    return NextResponse.json({ error: "invalid_credentials" }, { status: 403 });
  }

  // Resolved once here (not on every page load - see lib/auth/dal.ts) and
  // carried in the cookie for the life of the session.
  const userId = await resolveSupabaseUserId(email);
  const cookieValue = await createSessionCookieValue(email, userId);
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
