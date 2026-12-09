import { NextResponse } from "next/server";
import { getOptionalSession } from "@/lib/auth/dal";
import { addWordSentence, listWordSentences } from "@/lib/db/word-sentences";
import { findWord } from "@/lib/inspiration/daily";

export const dynamic = "force-dynamic";

const MAX_SENTENCE = 600;

export async function GET(): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ sentences: await listWordSentences(session.userId) });
}

export async function POST(request: Request): Promise<NextResponse> {
  const session = await getOptionalSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const word = typeof body?.word === "string" ? body.word.trim().toLowerCase() : "";
  const dateKey = typeof body?.date === "string" ? body.date : "";
  const sentence = typeof body?.sentence === "string" ? body.sentence.trim() : "";

  if (!findWord(word) || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !sentence || sentence.length > MAX_SENTENCE) {
    return NextResponse.json({ error: "invalid_params" }, { status: 400 });
  }
  const saved = await addWordSentence(session.userId, dateKey, word, sentence);
  return NextResponse.json({ sentence: saved }, { status: 201 });
}
