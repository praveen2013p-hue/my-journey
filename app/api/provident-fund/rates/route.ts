import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { savePfRates } from "@/lib/db/provident-fund";
import { parsePfRatesInput } from "@/lib/provident-fund";

export const dynamic = "force-dynamic";

/** Saves the PF interest rate for each financial year shown in the editor (blank = EPFO's rate). */
export async function PUT(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const input = parsePfRatesInput(await request.json().catch(() => null));
  if (typeof input === "string") return NextResponse.json({ error: input }, { status: 400 });
  await savePfRates(session.userId, input);
  return NextResponse.json({ ok: true });
}
