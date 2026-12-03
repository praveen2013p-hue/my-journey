import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { deleteBook, updateBook, type BookUpdateInput } from "@/lib/db/books";
import type { BookStatus } from "@/lib/db/schema-types";

export const dynamic = "force-dynamic";

const VALID_STATUSES: BookStatus[] = ["want_to_read", "reading", "finished"];

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const update: BookUpdateInput = {};

  if (body?.title !== undefined) {
    if (typeof body.title !== "string" || !body.title.trim()) {
      return NextResponse.json({ error: "invalid_title" }, { status: 400 });
    }
    update.title = body.title.trim();
  }
  if (body?.author !== undefined) {
    update.author = typeof body.author === "string" && body.author.trim() ? body.author.trim() : null;
  }
  if (body?.status !== undefined) {
    if (body.status !== null && !(VALID_STATUSES as string[]).includes(body.status)) {
      return NextResponse.json({ error: "invalid_status" }, { status: 400 });
    }
    update.status = body.status;
  }

  const book = await updateBook(session.userId, id, update);
  return NextResponse.json({ book });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  await deleteBook(session.userId, id);
  return NextResponse.json({ ok: true });
}
