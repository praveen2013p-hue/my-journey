/**
 * Daily notification checks, called by Vercel Cron (vercel.json). Public
 * path (no session); protected by CRON_SECRET exactly like the backup cron.
 *   ?job=due    vault due dates + SIP days (morning)
 *   ?job=price  stop-loss hits on open trades (after each market closes)
 */

import { NextResponse } from "next/server";
import { runDueCheck, runPriceCheck } from "@/lib/push/run";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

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
  const job = new URL(request.url).searchParams.get("job");
  try {
    const result: Record<string, unknown> = {};
    if (job === "due" || job === null) result.due = await runDueCheck();
    if (job === "price" || job === null) result.price = await runPriceCheck();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error("[cron/notify] failed", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
