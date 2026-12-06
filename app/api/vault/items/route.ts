import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { createVaultItem } from "@/lib/db/vault-items";
import { parseCategory, parseVaultItemFields } from "./shared";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const category = parseCategory(body?.category);
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const institution = typeof body?.institution === "string" ? body.institution.trim() : "";

  if (!category || !title || !institution) {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  const fields = parseVaultItemFields(body, category);
  if (fields === "invalid") {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }

  const item = await createVaultItem(session.userId, { category, title, institution, ...fields });
  return NextResponse.json({ item }, { status: 201 });
}
