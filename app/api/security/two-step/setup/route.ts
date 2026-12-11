import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/security-route";
import { cancelTwoStepSetup, startTwoStepSetup } from "@/lib/auth/two-step";

export const dynamic = "force-dynamic";

/** Starts set-up: new secret (inactive until confirmed) + QR code. */
export async function POST(): Promise<NextResponse> {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const result = await startTwoStepSetup(session.email, session.email.split("@")[0]);
  if ("error" in result) return NextResponse.json(result, { status: 409 });
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}

/** Cancels a half-finished set-up. Never touches two-step that is already on. */
export async function DELETE(): Promise<NextResponse> {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  await cancelTwoStepSetup(session.email);
  return NextResponse.json({ ok: true });
}
