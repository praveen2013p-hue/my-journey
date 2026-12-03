import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { createPersonalNote } from "@/lib/db/personal-notes";
import { findOrCreateStrategyTag } from "@/lib/db/strategy-tags";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const bookId = typeof body?.book_id === "string" && body.book_id ? body.book_id : null;
  const insight = typeof body?.insight === "string" ? body.insight.trim() : "";
  const pageRef = typeof body?.page_ref === "string" && body.page_ref.trim() ? body.page_ref.trim() : null;
  const strategyTagNameRaw =
    typeof body?.strategy_tag_name === "string" && body.strategy_tag_name.trim()
      ? body.strategy_tag_name.trim()
      : null;

  if (!insight) {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  // Same "pick or type to create" pairing every other Strategy Tag entry
  // point uses (AddExecutionModal etc.) - typing a new name here creates it
  // in your own strategy_tags too, so it's available there afterward.
  let strategyTagName: string | null = null;
  if (strategyTagNameRaw) {
    const tag = await findOrCreateStrategyTag(session.userId, strategyTagNameRaw);
    strategyTagName = tag.name;
  }

  const note = await createPersonalNote(session.userId, {
    book_id: bookId,
    insight,
    page_ref: pageRef,
    strategy_tag_name: strategyTagName,
  });
  return NextResponse.json({ note }, { status: 201 });
}
