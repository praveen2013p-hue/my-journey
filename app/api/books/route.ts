import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { createBook } from "@/lib/db/books";
import type { BookStatus } from "@/lib/db/schema-types";
import { isValidReadDate } from "@/lib/personal-space/read-date";
import { normaliseCoverUrl } from "@/lib/personal-space/covers";

export const dynamic = "force-dynamic";

const VALID_STATUSES: BookStatus[] = ["want_to_read", "reading", "finished"];

function parseStatus(value: unknown): BookStatus | null {
  return typeof value === "string" && (VALID_STATUSES as string[]).includes(value) ? (value as BookStatus) : null;
}

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const author = typeof body?.author === "string" && body.author.trim() ? body.author.trim() : null;
  const status = body?.status ? parseStatus(body.status) : null;
  const genre = typeof body?.genre === "string" && body.genre.trim() ? body.genre.trim() : null;
  const total_pages =
    typeof body?.total_pages === "number" && Number.isFinite(body.total_pages) && body.total_pages > 0
      ? body.total_pages
      : null;

  if (body?.finished_at != null && !isValidReadDate(body.finished_at)) {
    return NextResponse.json({ error: "invalid_finished_at" }, { status: 400 });
  }
  const finished_at = body?.finished_at ?? undefined;
  const cover_url = body?.cover_url ? normaliseCoverUrl(body.cover_url) : null;
  if (body?.cover_url && !cover_url) {
    return NextResponse.json({ error: "invalid_cover_url" }, { status: 400 });
  }

  if (!title) {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  const book = await createBook(session.userId, { title, author, status, genre, total_pages, finished_at, cover_url });
  return NextResponse.json({ book }, { status: 201 });
}
