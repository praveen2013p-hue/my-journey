import { NextResponse } from "next/server";
import { isOwnerEmail } from "@/lib/auth/allowed-emails";
import { getOptionalSession } from "@/lib/auth/dal";
import { collectSnapshot } from "@/lib/backup/run";

export const dynamic = "force-dynamic";

/**
 * Full data export (owner only): every table, right now, as one readable
 * JSON file. Same shape as a nightly backup once decrypted, so it can be
 * restored the same way. Encrypted fields (vault numbers, two-step
 * secrets, Kite token) stay encrypted inside it.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session || !isOwnerEmail(session.email)) return NextResponse.redirect(new URL("/login", request.url));
  const snapshot = await collectSnapshot();
  const name = `my-journey-export-${snapshot.createdAt.slice(0, 10)}.json`;
  return new NextResponse(JSON.stringify(snapshot, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
