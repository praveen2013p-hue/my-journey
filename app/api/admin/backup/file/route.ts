import { NextResponse } from "next/server";
import { isOwnerEmail } from "@/lib/auth/allowed-emails";
import { getOptionalSession } from "@/lib/auth/dal";
import { DB_PREFIX } from "@/lib/backup/run";
import { getBackupStore } from "@/lib/backup/store";

export const dynamic = "force-dynamic";

/** Downloads one stored nightly file, still encrypted (owner only). scripts/decrypt-backup.mjs opens it. */
export async function GET(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session || !isOwnerEmail(session.email)) return NextResponse.redirect(new URL("/login", request.url));
  const date = new URL(request.url).searchParams.get("date") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: "bad_date" }, { status: 400 });
  const body = await getBackupStore().get(`${DB_PREFIX}${date}.mjb`);
  if (!body) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="my-journey-backup-${date}.mjb"`,
      "Cache-Control": "no-store",
    },
  });
}
