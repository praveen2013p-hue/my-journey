import { NextResponse } from "next/server";
import { revokeAuthSession } from "@/lib/db/auth-security";
import { SESSION_COOKIE_NAME, verifySessionCookieValue } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  // Kill this sign-in on the server too (auth_sessions), so a copy of the
  // cookie stops working - not just the browser forgetting it.
  const header = request.headers.get("cookie") ?? "";
  const raw = header
    .split(";")
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${SESSION_COOKIE_NAME}=`))
    ?.slice(SESSION_COOKIE_NAME.length + 1);
  const payload = await verifySessionCookieValue(raw ? decodeURIComponent(raw) : undefined);
  if (payload?.sid) {
    try {
      await revokeAuthSession(payload.sid, payload.email);
    } catch (err) {
      console.warn("[sign-out] could not revoke session", err);
    }
  }
  const response = NextResponse.redirect(new URL("/login", request.url), { status: 303 });
  response.cookies.delete(SESSION_COOKIE_NAME);
  return response;
}
