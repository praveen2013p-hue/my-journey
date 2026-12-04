import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { searchEverything } from "@/lib/search-data";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") ?? "";
  const results = await searchEverything(session.userId, q);
  return NextResponse.json({ results });
}
