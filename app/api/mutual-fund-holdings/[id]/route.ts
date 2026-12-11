import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { deleteMutualFundHolding, getMutualFundHolding, updateMutualFundHolding } from "@/lib/db/mutual-fund-holdings";
import { parseHoldingInput } from "@/lib/mf-holdings";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!(await getMutualFundHolding(session.userId, id))) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const parsed = parseHoldingInput(await request.json().catch(() => null), true);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const holding = await updateMutualFundHolding(session.userId, id, parsed.value);
  return holding ? NextResponse.json({ holding }) : NextResponse.json({ error: "not_found" }, { status: 404 });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!(await getMutualFundHolding(session.userId, id))) return NextResponse.json({ error: "not_found" }, { status: 404 });
  await deleteMutualFundHolding(session.userId, id);
  return NextResponse.json({ ok: true });
}
