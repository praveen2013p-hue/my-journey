/**
 * Next.js 16 renamed Middleware to Proxy (same mechanics, new name/file).
 * This is only the *optimistic* check (Next's own auth guide: "should not
 * be your only line of defense") — the real enforcement is
 * `lib/auth/dal.ts`'s `verifySession()`, called by every protected page.
 */

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { isEmailAllowed } from "@/lib/auth/allowed-emails";
import { isCrossSiteWrite } from "@/lib/auth/cross-site";
import { SESSION_COOKIE_NAME, verifySessionCookieValue } from "@/lib/auth/session";

// PWA metadata (manifest, icons, service worker, offline fallback) has to be
// reachable with no session - the browser/OS fetches these on their own,
// and the whole point of the offline page is serving it when there's no
// way to authenticate at all.
const PUBLIC_PREFIXES = [
  "/login",
  "/api/webhooks",
  // Vercel Cron - the route itself checks CRON_SECRET (app/api/cron/*).
  "/api/cron",
  "/api/auth",
  "/manifest.webmanifest",
  "/icon",
  "/apple-icon",
  "/sw.js",
  "/offline.html",
  "/api/pwa-icon-192",
  "/api/pwa-icon-512",
];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  if (isCrossSiteWrite(request)) {
    return NextResponse.json({ error: "forbidden_origin" }, { status: 403 });
  }

  const cookieValue = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const payload = await verifySessionCookieValue(cookieValue);
  const authenticated = Boolean(payload && isEmailAllowed(payload.email));

  if (!authenticated && !isPublicPath(pathname)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  // No "signed in -> skip /login" redirect here: this check can't see a
  // session that was signed out on the server (auth_sessions), and
  // bouncing such a cookie between /login and /dashboard would loop.
  // app/login/page.tsx does that redirect itself after the full check.
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
