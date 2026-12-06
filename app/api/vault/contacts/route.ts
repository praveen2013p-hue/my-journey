import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { createVaultContact } from "@/lib/db/vault-contacts";

export const dynamic = "force-dynamic";

function parseOptionalString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) return NextResponse.json({ error: "invalid_params" }, { status: 400 });

  const contact = await createVaultContact(session.userId, {
    name,
    role: parseOptionalString(body?.role),
    phone: parseOptionalString(body?.phone),
    email: parseOptionalString(body?.email),
    notes: parseOptionalString(body?.notes),
  });
  return NextResponse.json({ contact }, { status: 201 });
}
