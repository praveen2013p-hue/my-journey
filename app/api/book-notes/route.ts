import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { createBookNote } from "@/lib/db/book-notes";
import { findOrCreateStrategyTag } from "@/lib/db/strategy-tags";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const bookId = typeof body?.book_id === "string" ? body.book_id : "";
  const insight = typeof body?.insight === "string" ? body.insight.trim() : "";
  const pageRef = typeof body?.page_ref === "string" && body.page_ref.trim() ? body.page_ref.trim() : null;
  const strategyTagNameRaw =
    typeof body?.strategy_tag_name === "string" && body.strategy_tag_name.trim()
      ? body.strategy_tag_name.trim()
      : null;

  if (!bookId || !insight) {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  // Same "pick or type to create" pairing every other Strategy Tag entry
  // point uses (AddExecutionModal etc.) - typing a new name here creates it
  // in the logged-in user's own strategy_tags too, so it's available there
  // afterward, not just stored as a free-floating string on this note.
  let strategyTagName: string | null = null;
  if (strategyTagNameRaw) {
    const tag = await findOrCreateStrategyTag(session.userId, strategyTagNameRaw);
    strategyTagName = tag.name;
  }

  const note = await createBookNote({
    book_id: bookId,
    insight,
    page_ref: pageRef,
    strategy_tag_name: strategyTagName,
    created_by: session.email,
  });
  return NextResponse.json({ note }, { status: 201 });
}
