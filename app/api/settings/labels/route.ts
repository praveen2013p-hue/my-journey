import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { setUserLabels } from "@/lib/db/settings";

export const dynamic = "force-dynamic";

/** Your private page names - saved to your own settings row only. */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const labels = await setUserLabels(session.userId, body?.labels ?? {});
  return NextResponse.json({ ok: true, labels });
}
