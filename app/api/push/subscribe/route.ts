import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { deleteSubscription, isPushStorageReady, listSubscriptions, saveSubscription } from "@/lib/db/push-subscriptions";
import { isPushConfigured } from "@/lib/push/send";

export const dynamic = "force-dynamic";

/** What Settings needs: is push set up on the server, and is this phone (endpoint) subscribed. */
export async function GET(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const endpoint = new URL(request.url).searchParams.get("endpoint");
  const subs = await listSubscriptions(session.userId);
  const mine = endpoint ? subs.find((s) => s.endpoint === endpoint) : undefined;
  return NextResponse.json({
    configured: isPushConfigured() && isPushStorageReady(),
    publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null,
    subscribed: Boolean(mine),
    prefs: mine?.prefs ?? null,
    devices: subs.length,
  });
}

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const endpoint = body?.endpoint;
  const p256dh = body?.keys?.p256dh;
  const auth = body?.keys?.auth;
  if (typeof endpoint !== "string" || !endpoint.startsWith("https://") || typeof p256dh !== "string" || typeof auth !== "string") {
    return NextResponse.json({ error: "invalid_subscription" }, { status: 400 });
  }
  const ok = await saveSubscription(session.userId, {
    endpoint,
    p256dh,
    auth,
    userAgent: request.headers.get("user-agent")?.slice(0, 200) ?? null,
  });
  if (!ok) return NextResponse.json({ error: "not_set_up" }, { status: 503 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof body?.endpoint !== "string") return NextResponse.json({ error: "invalid" }, { status: 400 });
  await deleteSubscription(session.userId, body.endpoint);
  return NextResponse.json({ ok: true });
}
