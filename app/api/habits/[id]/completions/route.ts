import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { markHabitComplete, unmarkHabitComplete } from "@/lib/db/habits";

export const dynamic = "force-dynamic";

function isDateString(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** Marks one period (a day, or the Monday of a week) complete - idempotent, see lib/db/habits.ts. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!isDateString(body?.period_key)) {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  await markHabitComplete(session.userId, id, body.period_key);
  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const periodKey = new URL(request.url).searchParams.get("period_key");
  if (!isDateString(periodKey)) {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  await unmarkHabitComplete(session.userId, id, periodKey);
  return NextResponse.json({ ok: true });
}
