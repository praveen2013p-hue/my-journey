import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { createAlertRule, listAlertRules, type AlertRuleInput } from "@/lib/db/alert-rules";
import type { Grade, Market, SignalType } from "@/lib/db/schema-types";

export const dynamic = "force-dynamic";

const VALID_MARKETS: Market[] = ["IN", "US"];
const VALID_SIGNAL_TYPES: SignalType[] = ["breakout", "pullback"];
const VALID_GRADES: Grade[] = ["A", "B", "C"];

function asNullableNumber(value: unknown): number | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function parseRuleInput(body: Record<string, unknown> | null): AlertRuleInput | null {
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) return null;

  const market = body?.market;
  if (market !== null && !(VALID_MARKETS as string[]).includes(market as string)) return null;

  const signalType = body?.signal_type;
  if (signalType !== null && !(VALID_SIGNAL_TYPES as string[]).includes(signalType as string)) return null;

  const gradesRaw = body?.grades;
  let grades: Grade[] | null = null;
  if (gradesRaw !== null && gradesRaw !== undefined) {
    if (!Array.isArray(gradesRaw) || !gradesRaw.every((g) => (VALID_GRADES as string[]).includes(g))) return null;
    grades = gradesRaw as Grade[];
  }

  const minQualityScore = asNullableNumber(body?.min_quality_score);
  const minVolRatio = asNullableNumber(body?.min_vol_ratio);
  const minMrs = asNullableNumber(body?.min_mrs);
  const minRsRating = asNullableNumber(body?.min_rs_rating);
  if (
    minQualityScore === undefined ||
    minVolRatio === undefined ||
    minMrs === undefined ||
    minRsRating === undefined
  ) {
    return null;
  }

  return {
    name,
    market: (market as Market | null) ?? null,
    signal_type: (signalType as SignalType | null) ?? null,
    grades,
    sector: typeof body?.sector === "string" && body.sector ? body.sector : null,
    industry: typeof body?.industry === "string" && body.industry ? body.industry : null,
    min_quality_score: minQualityScore,
    min_vol_ratio: minVolRatio,
    min_mrs: minMrs,
    min_rs_rating: minRsRating,
    enabled: body?.enabled !== false,
  };
}

export async function GET(): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const rules = await listAlertRules(session.userId);
  return NextResponse.json({ rules });
}

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const input = parseRuleInput(body);
  if (!input) return NextResponse.json({ error: "invalid_params" }, { status: 400 });

  const rule = await createAlertRule(session.userId, input);
  return NextResponse.json({ rule }, { status: 201 });
}
