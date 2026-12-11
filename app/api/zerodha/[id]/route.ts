import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { deleteZerodhaInvestment, updateZerodhaInvestment } from "@/lib/db/zerodha";
import { parseZerodhaInput } from "@/lib/zerodha-plan";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;
  const input = parseZerodhaInput(await request.json().catch(() => null));
  if (typeof input === "string") return NextResponse.json({ error: input }, { status: 400 });
  const investment = await updateZerodhaInvestment(session.userId, id, input);
  if (!investment) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ investment });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;
  await deleteZerodhaInvestment(session.userId, id);
  return NextResponse.json({ ok: true });
}
