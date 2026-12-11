import type { NextRequest } from "next/server";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Defence in depth against cross-site request forgery (security pass,
 * Dec 2026): the session cookie is already SameSite=Lax, and on top of
 * that any state-changing API call must come from this site's own pages.
 * TradingView's webhook is the one cross-site caller and has its own secret.
 */
export function isCrossSiteWrite(request: NextRequest): boolean {
  const { pathname } = request.nextUrl;
  if (SAFE_METHODS.has(request.method) || !pathname.startsWith("/api/")) return false;
  if (pathname === "/api/webhooks" || pathname.startsWith("/api/webhooks/")) return false;
  if (request.headers.get("sec-fetch-site") === "cross-site") return true;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host !== request.nextUrl.host;
  } catch {
    return true;
  }
}
