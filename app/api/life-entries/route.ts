import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { createLifeEntry } from "@/lib/db/life-entries";
import type { LifeEntryCategory } from "@/lib/db/schema-types";
import { parseLifeEntryFields } from "./shared";

export const dynamic = "force-dynamic";

const VALID_CATEGORIES: LifeEntryCategory[] = [
  "travel",
  "wishlist",
  "dream",
  "life",
  "things_to_experience",
  "financial_plan",
  "next_action",
];

function parseCategory(value: unknown): LifeEntryCategory | null {
  return typeof value === "string" && (VALID_CATEGORIES as string[]).includes(value)
    ? (value as LifeEntryCategory)
    : null;
}

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const category = parseCategory(body?.category);
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const note = typeof body?.note === "string" && body.note.trim() ? body.note.trim() : null;

  if (!category || !title) {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  const fields = parseLifeEntryFields(body);
  if (fields === "invalid") {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  const entry = await createLifeEntry(session.userId, { category, title, note, ...fields });
  return NextResponse.json({ entry }, { status: 201 });
}
