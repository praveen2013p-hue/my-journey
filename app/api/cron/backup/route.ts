/**
 * Nightly backup, called by Vercel Cron (vercel.json). Public path (no
 * session) so the scheduler can reach it; protected by CRON_SECRET, which
 * Vercel sends as "Authorization: Bearer <secret>". Without CRON_SECRET
 * set, it refuses everything.
 */

import { NextResponse } from "next/server";
import { runBackup } from "@/lib/backup/run";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  if (header.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < header.length; i++) diff |= header.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export async function GET(request: Request): Promise<NextResponse> {
  if (!authorized(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const result = await runBackup();
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}
