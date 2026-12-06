/**
 * The only way a document's bytes ever reach a browser - checks the
 * session first, then either redirects to a short-lived Supabase signed
 * URL or streams the local-dev file itself (lib/vault/storage.ts). The
 * storage path/bucket is never exposed to the client directly.
 */

import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { getVaultDocument } from "@/lib/db/vault-documents";
import { readVaultDocument } from "@/lib/vault/storage";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const document = await getVaultDocument(id);
  if (!document) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const source = await readVaultDocument(document.storage_path);
  if (source.kind === "redirect") {
    return NextResponse.redirect(source.url);
  }

  return new NextResponse(new Uint8Array(source.data), {
    headers: {
      "Content-Type": document.content_type,
      "Content-Disposition": `attachment; filename="${document.file_name.replace(/"/g, "")}"`,
    },
  });
}
