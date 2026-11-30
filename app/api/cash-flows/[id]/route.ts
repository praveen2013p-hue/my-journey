import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { deleteCashFlow, updateCashFlow, type CashFlowUpdateInput } from "@/lib/db/cash-flows";
import type { CashFlowType } from "@/lib/db/schema-types";

export const dynamic = "force-dynamic";

const VALID_TYPES: CashFlowType[] = ["deposit", "withdrawal", "dividend", "fee_other"];

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const update: CashFlowUpdateInput = {};

  if (body?.date !== undefined) {
    if (typeof body.date !== "string" || !body.date) {
      return NextResponse.json({ error: "invalid_date" }, { status: 400 });
    }
    update.date = body.date;
  }
  if (body?.type !== undefined) {
    if (typeof body.type !== "string" || !(VALID_TYPES as string[]).includes(body.type)) {
      return NextResponse.json({ error: "invalid_type" }, { status: 400 });
    }
    update.type = body.type as CashFlowType;
  }
  if (body?.amount !== undefined) {
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "invalid_amount" }, { status: 400 });
    }
    update.amount = amount;
  }
  if (body?.inr_amount !== undefined) {
    const inrAmount = body.inr_amount === null || body.inr_amount === "" ? null : Number(body.inr_amount);
    if (inrAmount !== null && (!Number.isFinite(inrAmount) || inrAmount <= 0)) {
      return NextResponse.json({ error: "invalid_inr_amount" }, { status: 400 });
    }
    update.inr_amount = inrAmount;
  }
  if (body?.fx_rate !== undefined) {
    const fxRate = body.fx_rate === null || body.fx_rate === "" ? null : Number(body.fx_rate);
    if (fxRate !== null && (!Number.isFinite(fxRate) || fxRate <= 0)) {
      return NextResponse.json({ error: "invalid_fx_rate" }, { status: 400 });
    }
    update.fx_rate = fxRate;
  }
  if (body?.note !== undefined) {
    update.note = typeof body.note === "string" && body.note.trim() ? body.note.trim() : null;
  }

  const cashFlow = await updateCashFlow(session.userId, id, update);
  return NextResponse.json({ cashFlow });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  await deleteCashFlow(session.userId, id);
  return NextResponse.json({ ok: true });
}
