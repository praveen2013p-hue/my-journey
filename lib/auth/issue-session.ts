/**
 * Shared by the password step (app/api/auth/login) and the two-step code
 * step (app/api/auth/two-step): records the sign-in in auth_sessions and
 * sets the session cookie (plus the once-per-sign-in welcome cookie).
 */

import type { NextResponse } from "next/server";
import { createAuthSession } from "../db/auth-security";
import { WELCOME_COOKIE, WELCOME_COOKIE_MAX_AGE } from "../inspiration/daily";
import {
  createSessionCookieValue,
  MFA_PENDING_COOKIE_NAME,
  MFA_PENDING_COOKIE_PATH,
  SESSION_COOKIE_MAX_AGE,
  SESSION_COOKIE_NAME,
} from "./session";
import { resolveSupabaseUserId } from "./supabase-user-id";

export function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

export async function issueSession(
  request: Request,
  response: NextResponse,
  email: string,
  usedTwoStep: boolean,
): Promise<void> {
  // Resolved once here (not on every page load - see lib/auth/dal.ts) and
  // carried in the cookie for the life of the session.
  const [userId, sid] = await Promise.all([
    resolveSupabaseUserId(email),
    createAuthSession({
      email,
      userAgent: request.headers.get("user-agent"),
      ip: clientIp(request),
      usedTwoStep,
    }),
  ]);
  const cookieValue = await createSessionCookieValue(email, userId, sid ?? undefined);
  response.cookies.set(SESSION_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_COOKIE_MAX_AGE,
  });
  response.cookies.set(MFA_PENDING_COOKIE_NAME, "", { path: MFA_PENDING_COOKIE_PATH, maxAge: 0 });
  // One welcome quote per sign-in (components/inspiration/WelcomeQuote.tsx).
  // Not httpOnly: the popup clears it from the browser once it has shown.
  response.cookies.set(WELCOME_COOKIE, "1", {
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: WELCOME_COOKIE_MAX_AGE,
  });
}
