import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { wouldCashGoNegative, computeCashBalance } from "@/lib/capital-ledger";
import { listCashFlows } from "@/lib/db/cash-flows";
import type { Market, TradeSide } from "@/lib/db/schema-types";
import { resolveOrCreateSymbolMapping } from "@/lib/db/symbol-map";
import { createTradeExecution, listTradeExecutions } from "@/lib/db/trade-executions";

export const dynamic = "force-dynamic";

function parseSide(value: unknown): TradeSide | null {
  return value === "buy" || value === "sell" ? value : null;
}

function parseMarket(value: unknown): Market | null {
  return value === "IN" || value === "US" ? value : null;
}

/** Add a buy or sell execution. FIFO matching happens at read time (lib/fifo.ts) - this just appends to the ledger. */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const market = parseMarket(body?.market);
  const date = typeof body?.date === "string" ? body.date : "";
  const symbol = typeof body?.symbol === "string" ? body.symbol.trim().toUpperCase() : "";
  const side = parseSide(body?.side);
  const qty = Number(body?.qty);
  const price = Number(body?.price);
  const feesRaw = body?.fees;
  const fees = feesRaw === null || feesRaw === undefined || feesRaw === "" ? 0 : Number(feesRaw);
  const strategyTagId = typeof body?.strategy_tag_id === "string" && body.strategy_tag_id ? body.strategy_tag_id : null;
  const stopLossRaw = body?.stop_loss;
  const stopLoss = stopLossRaw === null || stopLossRaw === undefined || stopLossRaw === "" ? null : Number(stopLossRaw);
  const notes = typeof body?.notes === "string" && body.notes.trim() ? body.notes.trim() : null;

  if (
    !market ||
    !date ||
    !symbol ||
    !side ||
    !Number.isFinite(qty) ||
    qty <= 0 ||
    !Number.isFinite(price) ||
    price <= 0 ||
    !Number.isFinite(fees) ||
    fees < 0 ||
    (stopLoss !== null && !Number.isFinite(stopLoss))
  ) {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  let cashWarning = false;
  if (side === "buy") {
    const [cashFlows, executions] = await Promise.all([
      listCashFlows(session.userId, market),
      listTradeExecutions(session.userId, market),
    ]);
    const currentCash = computeCashBalance(cashFlows, executions);
    cashWarning = wouldCashGoNegative(currentCash, qty, price, fees);
  }

  // So the Positions view can resolve a live quote for this ticker the same
  // way Breakouts/Sectors do for alert-derived tickers (BRIEF.md §17.7).
  // There's no exchange picker in this form, and neither Yahoo nor Kite needs
  // one to price a simple ticker - exchange is display-only metadata, so
  // leave it unset rather than asserting a specific (often wrong) exchange.
  await resolveOrCreateSymbolMapping(market, symbol, null);

  const execution = await createTradeExecution(session.userId, {
    market,
    date,
    symbol,
    side,
    qty,
    price,
    fees,
    strategy_tag_id: strategyTagId,
    stop_loss: side === "buy" ? stopLoss : null,
    alert_id: null,
    notes,
  });

  return NextResponse.json({ execution, cashWarning }, { status: 201 });
}
