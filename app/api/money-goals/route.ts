import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { createMoneyGoal, isMissingTable } from "@/lib/db/money-tools";
import { parseGoal } from "./parse";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const input = parseGoal(await request.json().catch(() => null));
  if (!input) return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  try {
    const goal = await createMoneyGoal(session.userId, input);
    return NextResponse.json({ goal }, { status: 201 });
  } catch (e) {
    if (isMissingTable(e)) return NextResponse.json({ error: "not_set_up" }, { status: 503 });
    throw e;
  }
}
