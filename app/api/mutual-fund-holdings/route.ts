import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { createMutualFundHolding, listMutualFundHoldings, type HoldingInput } from "@/lib/db/mutual-fund-holdings";
import { getMutualFundProfileById } from "@/lib/db/mutual-fund-profiles";
import { parseHoldingInput } from "@/lib/mf-holdings";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const profileId = new URL(request.url).searchParams.get("profile_id") ?? "";
  if (!profileId || !(await getMutualFundProfileById(session.userId, profileId))) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({ holdings: await listMutualFundHoldings(session.userId, profileId) });
}

/** Adds one fund to a profile's "Invested funds" list. */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const profileId = typeof body?.profile_id === "string" ? body.profile_id : "";
  if (!profileId || !(await getMutualFundProfileById(session.userId, profileId))) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const parsed = parseHoldingInput(body, false);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const holding = await createMutualFundHolding(session.userId, profileId, parsed.value as HoldingInput);
  return NextResponse.json({ holding }, { status: 201 });
}
