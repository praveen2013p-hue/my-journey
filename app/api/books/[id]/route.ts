import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { deleteBook, updateBook, type BookUpdateInput } from "@/lib/db/books";
import type { BookStatus } from "@/lib/db/schema-types";
import { isValidReadDate } from "@/lib/personal-space/read-date";
import { normaliseCoverUrl } from "@/lib/personal-space/covers";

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
  if (body?.rating !== undefined) {
    if (body.rating !== null && !(Number.isInteger(body.rating) && body.rating >= 1 && body.rating <= 5)) {
      return NextResponse.json({ error: "invalid_rating" }, { status: 400 });
    }
    update.rating = body.rating;
  }
  if (body?.review !== undefined) {
    update.review = typeof body.review === "string" && body.review.trim() ? body.review.trim() : null;
  }
  if (body?.key_takeaway !== undefined) {
    update.key_takeaway = typeof body.key_takeaway === "string" && body.key_takeaway.trim() ? body.key_takeaway.trim() : null;
  }
  if (body?.genre !== undefined) {
    update.genre = typeof body.genre === "string" && body.genre.trim() ? body.genre.trim() : null;
  }
  if (body?.current_page !== undefined) {
    update.current_page =
      typeof body.current_page === "number" && Number.isFinite(body.current_page) && body.current_page >= 0
        ? body.current_page
        : null;
  }
  if (body?.total_pages !== undefined) {
    update.total_pages =
      typeof body.total_pages === "number" && Number.isFinite(body.total_pages) && body.total_pages > 0
        ? body.total_pages
        : null;
  }

  if (body?.finished_at !== undefined) {
    if (body.finished_at !== null && !isValidReadDate(body.finished_at)) {
      return NextResponse.json({ error: "invalid_finished_at" }, { status: 400 });
    }
    update.finished_at = body.finished_at;
  }

  if (body?.cover_url !== undefined) {
    if (body.cover_url === null || body.cover_url === "") {
      update.cover_url = null;
    } else {
      const cover = normaliseCoverUrl(body.cover_url);
      if (!cover) return NextResponse.json({ error: "invalid_cover_url" }, { status: 400 });
      update.cover_url = cover;
    }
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
