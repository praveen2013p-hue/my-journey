import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { setUserNavLayout } from "@/lib/db/settings";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  try {
    await setUserNavLayout(session.userId, body?.layout);
  } catch {
    return NextResponse.json({ error: "invalid_layout" }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
