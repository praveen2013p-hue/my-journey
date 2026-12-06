import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { deleteVaultContact, updateVaultContact, type VaultContactUpdateInput } from "@/lib/db/vault-contacts";

export const dynamic = "force-dynamic";

function parseOptionalString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const update: VaultContactUpdateInput = {};

  if (body?.name !== undefined) {
    if (typeof body.name !== "string" || !body.name.trim()) {
      return NextResponse.json({ error: "invalid_name" }, { status: 400 });
    }
    update.name = body.name.trim();
  }
  if (body?.role !== undefined) update.role = parseOptionalString(body.role);
  if (body?.phone !== undefined) update.phone = parseOptionalString(body.phone);
  if (body?.email !== undefined) update.email = parseOptionalString(body.email);
  if (body?.notes !== undefined) update.notes = parseOptionalString(body.notes);

  const contact = await updateVaultContact(id, update);
  return NextResponse.json({ contact });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  await deleteVaultContact(id);
  return NextResponse.json({ ok: true });
}
