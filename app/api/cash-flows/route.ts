import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { createCashFlow } from "@/lib/db/cash-flows";
import type { CashFlowType } from "@/lib/db/schema-types";

export const dynamic = "force-dynamic";

const VALID_TYPES: CashFlowType[] = ["deposit", "withdrawal", "dividend", "fee_other"];

function parseType(value: unknown): CashFlowType | null {
  return typeof value === "string" && (VALID_TYPES as string[]).includes(value) ? (value as CashFlowType) : null;
}

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const date = typeof body?.date === "string" ? body.date : "";
  const type = parseType(body?.type);
  const amount = Number(body?.amount);
  const note = typeof body?.note === "string" && body.note.trim() ? body.note.trim() : null;

  if (!date || !type || !Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  const cashFlow = await createCashFlow(session.userId, { date, type, amount, note });
  return NextResponse.json({ cashFlow }, { status: 201 });
}
