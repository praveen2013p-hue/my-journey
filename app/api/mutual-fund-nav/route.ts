import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { latestNav, searchSchemes } from "@/lib/mf-nav";

export const dynamic = "force-dynamic";

/** ?q= searches AMFI scheme names; ?code= returns one scheme's latest NAV, fund house and category. */
export async function GET(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  if (code) {
    const scheme = await latestNav(code);
    return scheme ? NextResponse.json({ scheme }) : NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const results = await searchSchemes(params.get("q") ?? "");
  return NextResponse.json({ results });
}
