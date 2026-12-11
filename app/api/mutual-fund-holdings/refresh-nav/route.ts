import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { listMutualFundHoldings, updateMutualFundHolding } from "@/lib/db/mutual-fund-holdings";
import { getMutualFundProfileById } from "@/lib/db/mutual-fund-profiles";
import { latestNav } from "@/lib/mf-nav";

export const dynamic = "force-dynamic";

/** Fetches the latest NAV for every fund of a profile that has an AMFI code, and saves it. */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const profileId = typeof body?.profile_id === "string" ? body.profile_id : "";
  if (!profileId || !(await getMutualFundProfileById(session.userId, profileId))) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const holdings = (await listMutualFundHoldings(session.userId, profileId)).filter((h) => h.scheme_code && h.status !== "redeemed");
  const results = await Promise.all(
    holdings.map(async (h) => {
      const s = await latestNav(h.scheme_code as string);
      if (!s) return { id: h.id, ok: false };
      if (s.nav !== h.nav || s.navDate !== h.nav_date) {
        await updateMutualFundHolding(session.userId, h.id, { nav: s.nav, nav_date: s.navDate });
      }
      return { id: h.id, ok: true };
    }),
  );
  return NextResponse.json({ updated: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length });
}
