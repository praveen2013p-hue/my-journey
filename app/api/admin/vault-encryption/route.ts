import { NextResponse } from "next/server";
import { isOwnerEmail } from "@/lib/auth/allowed-emails";
import { getOptionalSession } from "@/lib/auth/dal";
import { encryptExistingVaultData } from "@/lib/vault/encrypt-existing";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Settings > Security "Encrypt older vault data" (owner only). Backs up first; see lib/vault/encrypt-existing.ts. */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session || !isOwnerEmail(session.email)) return NextResponse.redirect(new URL("/login", request.url), { status: 303 });
  const result = await encryptExistingVaultData();
  if (!result.ok) console.error("[vault-encryption]", result.error);
  const url = new URL("/settings", request.url);
  url.searchParams.set(
    "vaultEnc",
    result.ok ? `ok:${result.fieldsEncrypted}:${result.documentsEncrypted}` : "error",
  );
  url.hash = "security";
  return NextResponse.redirect(url, { status: 303 });
}
