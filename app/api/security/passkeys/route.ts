import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/security-route";
import { deletePasskey } from "@/lib/db/auth-security";

export const dynamic = "force-dynamic";

/** Remove one phone key. The session is enough: it only ever makes sign-in stricter-or-equal (the app code still works). */
export async function DELETE(request: Request): Promise<NextResponse> {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const body = await request.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id.slice(0, 600) : "";
  if (!id) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  await deletePasskey(session.email, id);
  return NextResponse.json({ ok: true });
}
