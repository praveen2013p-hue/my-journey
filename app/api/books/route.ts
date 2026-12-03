import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { createBook } from "@/lib/db/books";
import type { BookStatus } from "@/lib/db/schema-types";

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

  if (!title) {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  const book = await createBook({ title, author, status, created_by: session.email });
  return NextResponse.json({ book }, { status: 201 });
}
