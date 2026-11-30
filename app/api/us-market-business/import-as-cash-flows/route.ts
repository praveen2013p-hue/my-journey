import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { createCashFlow, listCashFlows } from "@/lib/db/cash-flows";
import { listUsTradingCapitalEntries } from "@/lib/db/us-trading-capital";

export const dynamic = "force-dynamic";

/**
 * One-time, additive import: turns the old monthly US Trading Capital
 * entries' amount_added/withdrawal into dated cash_flows, so switching to
 * the new tracker doesn't lose that history (direct ask - "Replace it...
 * offer to import its existing monthly entries"). Never touches
 * us_trading_capital_entries itself. Guarded to run only once (while
 * cash_flows is still empty) so a double-click can't duplicate rows.
 */
export async function POST(): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const existing = await listCashFlows(session.userId, "US");
  if (existing.length > 0) {
    return NextResponse.json({ error: "cash_flows_not_empty" }, { status: 409 });
  }

  const entries = await listUsTradingCapitalEntries(session.userId);
  let imported = 0;
  for (const entry of entries) {
    if (entry.amount_added > 0) {
      await createCashFlow(session.userId, {
        market: "US",
        date: entry.month,
        type: "deposit",
        amount: entry.amount_added,
        inr_amount: entry.inr_amount,
        fx_rate: entry.fx_rate,
        note: "Imported from US Trading Capital",
      });
      imported += 1;
    } else if (entry.amount_added < 0) {
      // The old tracker allowed a negative amount_added as a correction/reversal
      // (negative_amount_note) - net cash effect is the same as a withdrawal, and
      // dropping it silently would overstate "Total cash deposited" in the new tracker.
      await createCashFlow(session.userId, {
        market: "US",
        date: entry.month,
        type: "withdrawal",
        amount: Math.abs(entry.amount_added),
        inr_amount: null,
        fx_rate: null,
        note: entry.negative_amount_note
          ? `Imported correction from US Trading Capital: ${entry.negative_amount_note}`
          : "Imported correction from US Trading Capital",
      });
      imported += 1;
    }
    if (entry.withdrawal > 0) {
      await createCashFlow(session.userId, {
        market: "US",
        date: entry.month,
        type: "withdrawal",
        amount: entry.withdrawal,
        inr_amount: null,
        fx_rate: null,
        note: "Imported from US Trading Capital",
      });
      imported += 1;
    }
  }

  return NextResponse.json({ ok: true, imported });
}
