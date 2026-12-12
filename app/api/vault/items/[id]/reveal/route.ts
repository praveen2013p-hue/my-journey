/**
 * The only route that ever returns a decrypted policy/account/loan number
 * in full. Kept separate from the item itself so the page's normal
 * server-rendered HTML never carries the plaintext value - the UI calls
 * this only when the person explicitly clicks "Show" (components/vault).
 *
 * Since the Dec 2026 audit it also needs a recent unlock (two-step code or
 * password, app/api/vault/unlock) and records who looked (vault_access_log).
 */

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getOptionalSession } from "@/lib/auth/dal";
import { greetingNameForEmail } from "@/lib/auth/login-credentials";
import { VAULT_UNLOCK_COOKIE_NAME, verifyVaultUnlockCookieValue } from "@/lib/auth/session";
import { revealVaultItemIdentifier } from "@/lib/db/vault-items";
import { latestVaultViews, logVaultView } from "@/lib/db/security-log";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const unlock = (await cookies()).get(VAULT_UNLOCK_COOKIE_NAME)?.value;
  if (!(await verifyVaultUnlockCookieValue(unlock, { email: session.email, sid: session.sessionId }))) {
    return NextResponse.json({ error: "locked" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  }

  const { id } = await params;
  const [identifier, previous] = await Promise.all([revealVaultItemIdentifier(id), latestVaultViews([id])]);
  if (identifier !== null) await logVaultView(id, session.email);
  const last = previous[id];
  return NextResponse.json(
    { identifier, previous: last ? { by: greetingNameForEmail(last.viewer_email) ?? "someone", at: last.viewed_at } : null },
    { headers: { "Cache-Control": "no-store" } },
  );
}
