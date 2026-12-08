import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { deleteAlertRule, updateAlertRule, type AlertRuleInput } from "@/lib/db/alert-rules";
import type { Grade, Market, SignalType } from "@/lib/db/schema-types";

export const dynamic = "force-dynamic";

const VALID_MARKETS: Market[] = ["IN", "US"];
const VALID_SIGNAL_TYPES: SignalType[] = ["breakout", "pullback"];
const VALID_GRADES: Grade[] = ["A", "B", "C"];

/** Only the fields actually present in `body` are included in the patch - everything else on the rule stays as it was. */
function parsePartialRuleInput(body: Record<string, unknown> | null): Partial<AlertRuleInput> | null {
  if (!body) return null;
  const patch: Partial<AlertRuleInput> = {};

  if ("name" in body) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return null;
    patch.name = name;
  }
  if ("market" in body) {
    if (body.market !== null && !(VALID_MARKETS as string[]).includes(body.market as string)) return null;
    patch.market = (body.market as Market | null) ?? null;
  }
  if ("signal_type" in body) {
    if (body.signal_type !== null && !(VALID_SIGNAL_TYPES as string[]).includes(body.signal_type as string)) {
      return null;
    }
    patch.signal_type = (body.signal_type as SignalType | null) ?? null;
  }
  if ("grades" in body) {
    if (body.grades === null) {
      patch.grades = null;
    } else if (Array.isArray(body.grades) && body.grades.every((g) => (VALID_GRADES as string[]).includes(g))) {
      patch.grades = body.grades as Grade[];
    } else {
      return null;
    }
  }
  if ("sector" in body) patch.sector = typeof body.sector === "string" && body.sector ? body.sector : null;
  if ("industry" in body) patch.industry = typeof body.industry === "string" && body.industry ? body.industry : null;
  for (const key of ["min_quality_score", "min_vol_ratio", "min_mrs", "min_rs_rating"] as const) {
    if (!(key in body)) continue;
    const value = body[key];
    if (value === null || value === "") {
      patch[key] = null;
    } else if (typeof value === "number" && Number.isFinite(value)) {
      patch[key] = value;
    } else {
      return null;
    }
  }
  if ("enabled" in body) {
    if (typeof body.enabled !== "boolean") return null;
    patch.enabled = body.enabled;
  }

  return patch;
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const patch = parsePartialRuleInput(body);
  if (!patch) return NextResponse.json({ error: "invalid_params" }, { status: 400 });

  const { id } = await params;
  await updateAlertRule(session.userId, id, patch);
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  await deleteAlertRule(session.userId, id);
  return NextResponse.json({ ok: true });
}
