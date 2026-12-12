import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { setUserLook } from "@/lib/db/settings";
import { isLook } from "@/lib/looks";

export const dynamic = "force-dynamic";

/** Saves the full-site look ({ look }) - or the old { theme: "dark" | "light" }, mapped to the classic look. */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const look = isLook(body?.look)
    ? body.look
    : body?.theme === "dark"
      ? "classic-dark"
      : body?.theme === "light"
        ? "classic-light"
        : null;
  if (!look) return NextResponse.json({ error: "invalid_look" }, { status: 400 });

  await setUserLook(session.userId, look);
  return NextResponse.json({ ok: true });
}
