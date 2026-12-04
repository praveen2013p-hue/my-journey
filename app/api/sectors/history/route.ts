import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { listSectorSnapshotHistory } from "@/lib/db/sectors";
import type { Market } from "@/lib/db/schema-types";

export const dynamic = "force-dynamic";

/** Sectors page drill-down: a real multi-week Mansfield RS / 30W-MA chart, replacing the tiny 13W sparkline. */
export async function GET(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const market = searchParams.get("market");
  const sector = searchParams.get("sector");
  if ((market !== "IN" && market !== "US") || !sector) {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  const history = await listSectorSnapshotHistory(market as Market);
  const points = history
    .filter((s) => s.sector === sector)
    .map((s) => ({ weekEnding: s.week_ending, mrs: s.mrs, vsMa: s.vs_ma }));
  return NextResponse.json({ points });
}
