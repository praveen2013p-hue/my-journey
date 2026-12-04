import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { deleteLifeEntry, updateLifeEntry, type LifeEntryUpdateInput } from "@/lib/db/life-entries";
import { parsePartialLifeEntryFields } from "../shared";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const update: LifeEntryUpdateInput = {};

  if (body?.title !== undefined) {
    if (typeof body.title !== "string" || !body.title.trim()) {
      return NextResponse.json({ error: "invalid_title" }, { status: 400 });
    }
    update.title = body.title.trim();
  }
  if (body?.note !== undefined) {
    update.note = typeof body.note === "string" && body.note.trim() ? body.note.trim() : null;
  }
  if (body?.done !== undefined) {
    update.done = Boolean(body.done);
  }

  const fields = parsePartialLifeEntryFields(body);
  if (fields === "invalid") {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }
  Object.assign(update, fields);

  const entry = await updateLifeEntry(session.userId, id, update);
  return NextResponse.json({ entry });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  await deleteLifeEntry(session.userId, id);
  return NextResponse.json({ ok: true });
}
