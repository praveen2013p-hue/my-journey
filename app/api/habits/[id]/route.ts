import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { archiveHabit } from "@/lib/db/habits";

export const dynamic = "force-dynamic";

/** Archives rather than hard-deletes (lib/db/habits.ts) - past completions/streak history stay intact. */
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  await archiveHabit(session.userId, id);
  return NextResponse.json({ ok: true });
}
