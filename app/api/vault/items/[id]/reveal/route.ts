/**
 * The only route that ever returns a decrypted policy/account/loan number
 * in full. Kept separate from the item itself so the page's normal
 * server-rendered HTML never carries the plaintext value - the UI calls
 * this only when the person explicitly clicks "Show" (components/vault).
 */

import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { revealVaultItemIdentifier } from "@/lib/db/vault-items";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const identifier = await revealVaultItemIdentifier(id);
  return NextResponse.json({ identifier });
}
