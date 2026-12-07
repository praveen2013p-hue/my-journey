import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { createHabit } from "@/lib/db/habits";
import type { HabitFrequency } from "@/lib/db/schema-types";

export const dynamic = "force-dynamic";

const VALID_FREQUENCIES: HabitFrequency[] = ["daily", "weekly"];

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const frequency = body?.frequency;

  if (!name || !(VALID_FREQUENCIES as string[]).includes(frequency)) {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  const habit = await createHabit(session.userId, name, frequency as HabitFrequency);
  return NextResponse.json({ habit }, { status: 201 });
}
