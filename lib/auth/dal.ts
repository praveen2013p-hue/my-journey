/**
 * Data Access Layer session check (Next.js auth guide's recommended
 * pattern). This, not `proxy.ts`, is the real enforcement point —
 * `proxy.ts` only does a cheap optimistic redirect. `userId` is the
 * per-user RLS/foreign-key value every per-user table expects: the raw
 * email without Supabase, or a real `auth.users` id once Supabase is
 * configured (lib/auth/supabase-user-id.ts - DECISIONS.md).
 */

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { isEmailAllowed } from "./allowed-emails";
import { SESSION_COOKIE_NAME, verifySessionCookieValue } from "./session";
import { resolveSupabaseUserId } from "./supabase-user-id";
import { lookupAuthSession, touchAuthSession } from "../db/auth-security";

export interface Session {
  email: string;
  userId: string;
  /** This sign-in's auth_sessions id (undefined while session tracking isn't set up). */
  sessionId?: string;
}

// Writing last_seen_at on every page load would be a DB write per click;
// once every 10 minutes is plenty for "last active" in Settings.
const TOUCH_EVERY_MS = 10 * 60_000;

async function readSession(): Promise<Session | null> {
  const cookieStore = await cookies();
  const value = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const payload = await verifySessionCookieValue(value);
  if (!payload || !isEmailAllowed(payload.email)) return null;
  // Server-side sign-out (migration 0034): the cookie's session must still
  // be live in auth_sessions. "untracked" = table not created yet, so the
  // old cookie-only behaviour applies and nobody is locked out.
  const lookup = await lookupAuthSession(payload.sid, payload.email);
  if (lookup.kind === "invalid") return null;
  if (lookup.kind === "active" && Date.now() - Date.parse(lookup.row.last_seen_at) > TOUCH_EVERY_MS) {
    await touchAuthSession(lookup.row.id);
  }
  // Normally already resolved at login time and carried in the cookie
  // (app/api/auth/login) - this per-request Admin API call only runs
  // as a fallback for a cookie issued before that existed.
  const userId = payload.userId ?? (await resolveSupabaseUserId(payload.email));
  return { email: payload.email, userId, sessionId: lookup.kind === "active" ? lookup.row.id : undefined };
}

/** Use in any protected server component/layout/route. Redirects to /login if not signed in by an allow-listed email. */
export const verifySession = cache(async (): Promise<Session> => {
  const session = await readSession();
  if (!session) redirect("/login");
  return session;
});

/** For places that render differently when signed out instead of redirecting (e.g. the login page itself). */
export const getOptionalSession = cache(readSession);

export interface CookieIdentity {
  email: string;
  userId: string;
}

/**
 * Who the signed cookie says this is - HMAC-checked, but WITHOUT the
 * server-side sign-out check (auth_sessions). Only for starting a page's
 * database reads early; never render from it alone. Use `loadForSession`.
 */
const getCookieIdentity = cache(async (): Promise<CookieIdentity | null> => {
  const cookieStore = await cookies();
  const payload = await verifySessionCookieValue(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!payload || !isEmailAllowed(payload.email)) return null;
  const userId = payload.userId ?? (await resolveSupabaseUserId(payload.email));
  return { email: payload.email, userId };
});

/**
 * Speed (Dec 2026): runs a page's reads at the same time as the full
 * session check instead of after it, saving one database round trip on
 * every page. Safety is unchanged: nothing is returned (so nothing can be
 * rendered) until verifySession() has passed, and a signed-out session
 * still redirects to /login - the early reads are simply thrown away.
 * A read error is only surfaced after the session check, so a revoked
 * cookie always gets the redirect, never an error page.
 */
export async function loadForSession<T>(load: (me: CookieIdentity) => Promise<T>): Promise<[Session, T]> {
  const me = await getCookieIdentity();
  if (!me) redirect("/login");
  const settled = load(me).then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );
  const session = await verifySession();
  const result = await settled;
  if (!result.ok) throw result.error;
  return [session, result.value];
}
