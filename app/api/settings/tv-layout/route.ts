import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { setUserTvLayout } from "@/lib/db/settings";

export const dynamic = "force-dynamic";

/** Settings > Trading data: the TradingView layout the chart pop-up opens (form field tv_layout; empty clears it). */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const form = await request.formData();
  const raw = String(form.get("tv_layout") ?? "").slice(0, 500);
  try {
    const id = await setUserTvLayout(session.userId, raw);
    return NextResponse.redirect(new URL(`/settings?tvLayout=${id ? "saved" : "cleared"}#trading`, request.url), { status: 303 });
  } catch {
    return NextResponse.redirect(new URL("/settings?error=invalid_tv_layout#trading", request.url), { status: 303 });
  }
}
