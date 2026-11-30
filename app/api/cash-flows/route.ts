import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { createCashFlow } from "@/lib/db/cash-flows";
import type { CashFlowType, Market } from "@/lib/db/schema-types";

export const dynamic = "force-dynamic";

const VALID_TYPES: CashFlowType[] = ["deposit", "withdrawal", "dividend", "fee_other"];

function parseType(value: unknown): CashFlowType | null {
  return typeof value === "string" && (VALID_TYPES as string[]).includes(value) ? (value as CashFlowType) : null;
}

function parseMarket(value: unknown): Market | null {
  return value === "IN" || value === "US" ? value : null;
}

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const market = parseMarket(body?.market);
  const date = typeof body?.date === "string" ? body.date : "";
  const type = parseType(body?.type);
  const amount = Number(body?.amount);
  const note = typeof body?.note === "string" && body.note.trim() ? body.note.trim() : null;
  const inrAmountRaw = body?.inr_amount;
  const inrAmount = inrAmountRaw === null || inrAmountRaw === undefined || inrAmountRaw === "" ? null : Number(inrAmountRaw);
  const fxRateRaw = body?.fx_rate;
  const fxRate = fxRateRaw === null || fxRateRaw === undefined || fxRateRaw === "" ? null : Number(fxRateRaw);

  if (
    !market ||
    !date ||
    !type ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    (inrAmount !== null && (!Number.isFinite(inrAmount) || inrAmount <= 0)) ||
    (fxRate !== null && (!Number.isFinite(fxRate) || fxRate <= 0))
  ) {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  const cashFlow = await createCashFlow(session.userId, {
    market,
    date,
    type,
    amount,
    inr_amount: inrAmount,
    fx_rate: fxRate,
    note,
  });
  return NextResponse.json({ cashFlow }, { status: 201 });
}
