import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import {
  deleteTradeExecution,
  updateTradeExecution,
  type TradeExecutionUpdateInput,
} from "@/lib/db/trade-executions";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const update: TradeExecutionUpdateInput = {};

  if (body?.date !== undefined) {
    if (typeof body.date !== "string" || !body.date) {
      return NextResponse.json({ error: "invalid_date" }, { status: 400 });
    }
    update.date = body.date;
  }
  if (body?.qty !== undefined) {
    const qty = Number(body.qty);
    if (!Number.isFinite(qty) || qty <= 0) return NextResponse.json({ error: "invalid_qty" }, { status: 400 });
    update.qty = qty;
  }
  if (body?.price !== undefined) {
    const price = Number(body.price);
    if (!Number.isFinite(price) || price <= 0) return NextResponse.json({ error: "invalid_price" }, { status: 400 });
    update.price = price;
  }
  if (body?.fees !== undefined) {
    const fees = Number(body.fees);
    if (!Number.isFinite(fees) || fees < 0) return NextResponse.json({ error: "invalid_fees" }, { status: 400 });
    update.fees = fees;
  }
  if (body?.strategy_tag_id !== undefined) {
    update.strategy_tag_id = body.strategy_tag_id === null ? null : String(body.strategy_tag_id);
  }
  if (body?.stop_loss !== undefined) {
    const stopLoss = body.stop_loss === null || body.stop_loss === "" ? null : Number(body.stop_loss);
    if (stopLoss !== null && !Number.isFinite(stopLoss)) {
      return NextResponse.json({ error: "invalid_stop_loss" }, { status: 400 });
    }
    update.stop_loss = stopLoss;
  }

  const execution = await updateTradeExecution(session.userId, id, update);
  return NextResponse.json({ execution });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  await deleteTradeExecution(session.userId, id);
  return NextResponse.json({ ok: true });
}
