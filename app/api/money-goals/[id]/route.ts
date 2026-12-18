import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { deleteMoneyGoal, updateMoneyGoal } from "@/lib/db/money-tools";
import { parseGoal } from "../parse";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const input = parseGoal(await request.json().catch(() => null));
  if (!input) return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  const { id } = await params;
  await updateMoneyGoal(session.userId, id, input);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;
  await deleteMoneyGoal(session.userId, id);
  return NextResponse.json({ ok: true });
}
