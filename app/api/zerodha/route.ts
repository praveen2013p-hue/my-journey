import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { createZerodhaInvestment, listZerodhaInvestments } from "@/lib/db/zerodha";
import { parseZerodhaInput } from "@/lib/zerodha-plan";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const investments = await listZerodhaInvestments(session.userId);
  return NextResponse.json({ investments });
}

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const input = parseZerodhaInput(await request.json().catch(() => null));
  if (typeof input === "string") return NextResponse.json({ error: input }, { status: 400 });
  const investment = await createZerodhaInvestment(session.userId, input);
  return NextResponse.json({ investment }, { status: 201 });
}
