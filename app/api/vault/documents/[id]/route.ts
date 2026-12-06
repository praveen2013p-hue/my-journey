import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { deleteVaultDocumentRow, getVaultDocument } from "@/lib/db/vault-documents";
import { deleteVaultDocument } from "@/lib/vault/storage";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const document = await getVaultDocument(id);
  if (!document) return NextResponse.json({ error: "not_found" }, { status: 404 });

  await deleteVaultDocument(document.storage_path);
  await deleteVaultDocumentRow(id);
  return NextResponse.json({ ok: true });
}
