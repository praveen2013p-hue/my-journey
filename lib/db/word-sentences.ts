/**
 * Word-of-the-day sentences (direct ask: "give option to use them in my own
 * sentence"), stored as ordinary `personal_notes` rows so no migration is
 * needed: `insight` = the sentence, `page_ref` = "word-of-day:<date>:<word>",
 * no book, no strategy tag. Personal Space and search skip these rows
 * (isWordNote) so they don't show up as journal notes.
 */

import { isWordNote, parseWordNoteRef, wordNoteRef } from "@/lib/inspiration/daily";
import { createPersonalNote, deletePersonalNote, listAllPersonalNotes } from "./personal-notes";

export interface WordSentence {
  id: string;
  dateKey: string;
  word: string;
  sentence: string;
  createdAt: string;
}

export async function listWordSentences(userId: string): Promise<WordSentence[]> {
  const notes = await listAllPersonalNotes(userId);
  const out: WordSentence[] = [];
  for (const n of notes) {
    const ref = parseWordNoteRef(n.page_ref);
    if (!ref) continue;
    out.push({ id: n.id, dateKey: ref.dateKey, word: ref.word, sentence: n.insight, createdAt: n.created_at });
  }
  return out.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function addWordSentence(
  userId: string,
  dateKey: string,
  word: string,
  sentence: string,
): Promise<WordSentence> {
  const row = await createPersonalNote(userId, {
    book_id: null,
    insight: sentence,
    page_ref: wordNoteRef(dateKey, word),
    strategy_tag_name: null,
  });
  return { id: row.id, dateKey, word: word.toLowerCase(), sentence: row.insight, createdAt: row.created_at };
}

/** Deletes only if the row really is a word sentence of this user. */
export async function deleteWordSentence(userId: string, id: string): Promise<boolean> {
  const notes = await listAllPersonalNotes(userId);
  const row = notes.find((n) => n.id === id);
  if (!row || !isWordNote(row.page_ref)) return false;
  await deletePersonalNote(userId, id);
  return true;
}
