import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { listNpsEntries, upsertNpsEntry } from "@/lib/db/nps";
import type { NpsWithdrawalKind } from "@/lib/db/schema-types";

const WITHDRAWAL_KINDS: NpsWithdrawalKind[] = ["partial", "tier2", "exit", "other"];


export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const entries = await listNpsEntries(session.userId);
  return NextResponse.json({ entries });
}

/** Creates or replaces this month's entry - at most one entry per user per month. */
export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const monthRaw = typeof body?.month === "string" ? body.month : "";
  const month = /^\d{4}-\d{2}$/.test(monthRaw) ? `${monthRaw}-01` : monthRaw;

  const toNum = (raw: unknown): number => (raw === null || raw === undefined || raw === "" ? 0 : Number(raw));
  // A month's contribution is a mix of SIP, lumpsum and STP (DECISIONS.md) -
  // whenever any of these is given, amount_added is always their sum, never
  // trusted from the client directly, so the total can't drift from the parts.
  const hasBreakdown =
    body?.sip_amount !== undefined ||
    body?.lumpsum_amount !== undefined ||
    body?.stp_amount !== undefined ||
    body?.other_amount !== undefined;
  const sipAmount = hasBreakdown ? toNum(body?.sip_amount) : null;
  const lumpsumAmount = hasBreakdown ? toNum(body?.lumpsum_amount) : null;
  const stpAmount = hasBreakdown ? toNum(body?.stp_amount) : null;
  const otherAmount = hasBreakdown ? toNum(body?.other_amount) : null;
  const amountAdded = hasBreakdown
    ? (sipAmount ?? 0) + (lumpsumAmount ?? 0) + (stpAmount ?? 0) + (otherAmount ?? 0)
    : toNum(body?.amount_added);

  const withdrawalRaw = body?.withdrawal;
  const withdrawal = withdrawalRaw === null || withdrawalRaw === undefined || withdrawalRaw === "" ? 0 : Number(withdrawalRaw);
  // Withdrawal type (migration 0035): only passed on when the client sent it,
  // and forced to null when nothing was withdrawn.
  const kindRaw = body?.withdrawal_kind;
  const kindGiven = kindRaw !== undefined;
  if (kindGiven && kindRaw !== null && !WITHDRAWAL_KINDS.includes(kindRaw)) {
    return NextResponse.json({ error: "invalid_withdrawal_kind" }, { status: 400 });
  }
  const plannedAmountRaw = body?.planned_amount;
  const plannedAmount =
    plannedAmountRaw === null || plannedAmountRaw === undefined || plannedAmountRaw === "" ? null : Number(plannedAmountRaw);
  const currentValue = Number(body?.current_value);
  const notes = typeof body?.notes === "string" && body.notes.trim() ? body.notes.trim() : null;
  const negativeAmountNote =
    amountAdded < 0 && typeof body?.negative_amount_note === "string" && body.negative_amount_note.trim()
      ? body.negative_amount_note.trim()
      : null;

  if (
    !/^\d{4}-\d{2}-01$/.test(month) ||
    !Number.isFinite(amountAdded) ||
    (hasBreakdown && ![sipAmount, lumpsumAmount, stpAmount, otherAmount].every(Number.isFinite)) ||
    !Number.isFinite(withdrawal) ||
    withdrawal < 0 ||
    (plannedAmount !== null && (!Number.isFinite(plannedAmount) || plannedAmount < 0)) ||
    !Number.isFinite(currentValue) ||
    currentValue < 0
  ) {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  const entry = await upsertNpsEntry(session.userId, {
    month,
    amount_added: amountAdded,
    sip_amount: sipAmount,
    lumpsum_amount: lumpsumAmount,
    stp_amount: stpAmount,
    other_amount: otherAmount,
    withdrawal,
    ...(kindGiven ? { withdrawal_kind: withdrawal > 0 ? (kindRaw as NpsWithdrawalKind | null) : null } : {}),
    planned_amount: plannedAmount,
    current_value: currentValue,
    notes,
    negative_amount_note: negativeAmountNote,
  });
  return NextResponse.json({ entry }, { status: 201 });
}
