import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { markAlertsReviewed, unmarkAlertsReviewed } from "@/lib/db/alert-reviews";

export const dynamic = "force-dynamic";

/** Bulk mark/unmark reviewed - the Breakouts/Pullbacks table's "Mark N reviewed" / "Unmark" bulk action. */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const alertIds = body?.alert_ids;
  const reviewed = body?.reviewed;

  if (!Array.isArray(alertIds) || !alertIds.every((id) => typeof id === "string") || typeof reviewed !== "boolean") {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  if (reviewed) {
    await markAlertsReviewed(session.userId, alertIds);
  } else {
    await unmarkAlertsReviewed(session.userId, alertIds);
  }
  return NextResponse.json({ ok: true });
}
