/**
 * Username + password sign-in (DECISIONS.md) - replaces the Phase 1 "pick
 * your email, type the shared access code" flow. Configured accounts come
 * from lib/auth/login-credentials.ts (LOGIN_USERS env var, index-matched
 * to ALLOWED_EMAILS); only ever signs in as one of those two accounts'
 * real emails, never arbitrary input.
 */

import { NextResponse } from "next/server";
import { verifyLoginCredentials } from "@/lib/auth/login-credentials";
import { clearLoginFailures, loginRetryAfterSeconds, recordLoginFailure } from "@/lib/auth/login-throttle";
import { createSessionCookieValue, SESSION_COOKIE_MAX_AGE, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { resolveSupabaseUserId } from "@/lib/auth/supabase-user-id";
import { WELCOME_COOKIE, WELCOME_COOKIE_MAX_AGE } from "@/lib/inspiration/daily";

export const dynamic = "force-dynamic";

// Generous caps - only there so a huge body can't make scrypt chew on megabytes.
const MAX_USERNAME = 100;
const MAX_PASSWORD = 256;

function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

export async function POST(request: Request): Promise<NextResponse> {
  const body = await request.json().catch(() => null);
  const username = typeof body?.username === "string" ? body.username.slice(0, MAX_USERNAME) : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const ip = clientIp(request);

  // Brute-force guard (lib/auth/login-throttle.ts): too many wrong tries
  // from this IP or for this username pauses sign-in for a while.
  const retryAfter = loginRetryAfterSeconds(ip, username);
  if (retryAfter > 0) {
    return NextResponse.json(
      { error: "too_many_attempts", retryAfter },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }

  const email = password.length <= MAX_PASSWORD ? await verifyLoginCredentials(username, password) : null;
  if (!email) {
    recordLoginFailure(ip, username);
    return NextResponse.json({ error: "invalid_credentials" }, { status: 403 });
  }
  clearLoginFailures(ip, username);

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
  // One welcome quote per sign-in (components/inspiration/WelcomeQuote.tsx).
  // Not httpOnly: the popup clears it from the browser once it has shown.
  response.cookies.set(WELCOME_COOKIE, "1", {
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: WELCOME_COOKIE_MAX_AGE,
  });
  return response;
}
