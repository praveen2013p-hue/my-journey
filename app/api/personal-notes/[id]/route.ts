import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { deletePersonalNote, updatePersonalNote, type PersonalNoteUpdateInput } from "@/lib/db/personal-notes";
import { findOrCreateStrategyTag } from "@/lib/db/strategy-tags";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const update: PersonalNoteUpdateInput = {};

  if (body?.insight !== undefined) {
    if (typeof body.insight !== "string" || !body.insight.trim()) {
      return NextResponse.json({ error: "invalid_insight" }, { status: 400 });
    }
    update.insight = body.insight.trim();
  }
  if (body?.page_ref !== undefined) {
    update.page_ref = typeof body.page_ref === "string" && body.page_ref.trim() ? body.page_ref.trim() : null;
  }
  if (body?.strategy_tag_name !== undefined) {
    const raw =
      typeof body.strategy_tag_name === "string" && body.strategy_tag_name.trim()
        ? body.strategy_tag_name.trim()
        : null;
    if (raw) {
      const tag = await findOrCreateStrategyTag(session.userId, raw);
      update.strategy_tag_name = tag.name;
    } else {
      update.strategy_tag_name = null;
    }
  }

  const note = await updatePersonalNote(session.userId, id, update);
  return NextResponse.json({ note });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  await deletePersonalNote(session.userId, id);
  return NextResponse.json({ ok: true });
}
