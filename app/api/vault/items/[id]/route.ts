import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { deleteVaultItem, getVaultItem, updateVaultItem, type VaultItemUpdateInput } from "@/lib/db/vault-items";
import { parsePartialVaultItemFields } from "../shared";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const existing = await getVaultItem(id);
  if (!existing) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const body = await request.json().catch(() => null);
  const update: VaultItemUpdateInput = {};

  if (body?.title !== undefined) {
    if (typeof body.title !== "string" || !body.title.trim()) {
      return NextResponse.json({ error: "invalid_title" }, { status: 400 });
    }
    update.title = body.title.trim();
  }
  if (body?.institution !== undefined) {
    if (typeof body.institution !== "string" || !body.institution.trim()) {
      return NextResponse.json({ error: "invalid_institution" }, { status: 400 });
    }
    update.institution = body.institution.trim();
  }

  // category is immutable once created - sub_kind's valid set and which
  // amount/due_date fields mean what are all tied to it (shared.ts).
  const fields = parsePartialVaultItemFields(body, existing.category);
  if (fields === "invalid") {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }
  Object.assign(update, fields);

  const item = await updateVaultItem(id, update);
  return NextResponse.json({ item });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  await deleteVaultItem(id);
  return NextResponse.json({ ok: true });
}
