import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { deletePfEntry, updatePfEntry } from "@/lib/db/provident-fund";
import { parsePfEntryInput } from "@/lib/provident-fund";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;
  const input = parsePfEntryInput(await request.json().catch(() => null), false);
  if (typeof input === "string") return NextResponse.json({ error: input }, { status: 400 });
  const entry = await updatePfEntry(session.userId, id, input[0]);
  if (!entry) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ entry });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;
  await deletePfEntry(session.userId, id);
  return NextResponse.json({ ok: true });
}
