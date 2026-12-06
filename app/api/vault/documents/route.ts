/**
 * Uploads a document (policy PDF/scan, FD receipt, etc.) against a vault
 * item, or standalone (no vaultItemId - a will, property papers). Capped
 * at 4MB: comfortably under Vercel's default serverless request-body
 * limit, so a larger file fails here with a clear error instead of a
 * generic platform 413.
 */

import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { createVaultDocument } from "@/lib/db/vault-documents";
import { buildStoragePath, uploadVaultDocument } from "@/lib/vault/storage";

export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 4 * 1024 * 1024;
const ALLOWED_CONTENT_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
]);

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const vaultItemId = form?.get("vaultItemId");
  const titleRaw = form?.get("title");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "no_file" }, { status: 400 });
  }
  if (file.size === 0 || file.size > MAX_FILE_BYTES) {
    return NextResponse.json({ error: "file_too_large" }, { status: 400 });
  }
  if (!ALLOWED_CONTENT_TYPES.has(file.type)) {
    return NextResponse.json({ error: "unsupported_type" }, { status: 400 });
  }

  const title = typeof titleRaw === "string" && titleRaw.trim() ? titleRaw.trim() : file.name;
  const bytes = Buffer.from(await file.arrayBuffer());

  const id = crypto.randomUUID();
  const storagePath = buildStoragePath(id, file.name);
  await uploadVaultDocument(storagePath, bytes, file.type);

  const document = await createVaultDocument(
    session.userId,
    {
      vault_item_id: typeof vaultItemId === "string" && vaultItemId ? vaultItemId : null,
      title,
      storage_path: storagePath,
      file_name: file.name,
      file_size_bytes: file.size,
      content_type: file.type,
    },
    id,
  );

  return NextResponse.json({ document }, { status: 201 });
}
