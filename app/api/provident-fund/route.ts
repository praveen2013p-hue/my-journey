import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { createPfEntries, listPfEntries } from "@/lib/db/provident-fund";
import { parsePfEntryInput } from "@/lib/provident-fund";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ entries: await listPfEntries(session.userId) });
}

/** One entry, or a monthly contribution repeated for `repeat_months` months. */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const input = parsePfEntryInput(await request.json().catch(() => null), true);
  if (typeof input === "string") return NextResponse.json({ error: input }, { status: 400 });
  const entries = await createPfEntries(session.userId, input);
  return NextResponse.json({ entries }, { status: 201 });
}
