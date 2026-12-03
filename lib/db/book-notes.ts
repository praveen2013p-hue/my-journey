/**
 * Repository for `book_notes` (Book Notes feature, direct ask). Shared
 * between both allowed users, scoped by `book_id` - not per-user.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { BookNoteRow } from "./schema-types";

export interface CreateBookNoteInput {
  book_id: string;
  insight: string;
  page_ref: string | null;
  strategy_tag_name: string | null;
  created_by: string | null;
}

/** Every note across every book, oldest first - callers needing "by book" or "newest first" re-sort/group client-side. */
export async function listAllBookNotes(): Promise<BookNoteRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("book_notes").select("*").order("created_at", { ascending: true });
    if (error) throw error;
    return data as BookNoteRow[];
  }
  const store = await readStore();
  return [...store.book_notes].sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
}

export async function createBookNote(input: CreateBookNoteInput): Promise<BookNoteRow> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("book_notes").insert(input).select().single();
    if (error) throw error;
    return data as BookNoteRow;
  }
  return mutateStore((store) => {
    const row: BookNoteRow = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...input };
    store.book_notes.push(row);
    return row;
  });
}

export type BookNoteUpdateInput = Partial<Pick<BookNoteRow, "insight" | "page_ref" | "strategy_tag_name">>;

export async function updateBookNote(id: string, input: BookNoteUpdateInput): Promise<BookNoteRow | null> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("book_notes").update(input).eq("id", id).select().maybeSingle();
    if (error) throw error;
    return (data as BookNoteRow) ?? null;
  }
  return mutateStore((store) => {
    const row = store.book_notes.find((n) => n.id === id);
    if (!row) return null;
    Object.assign(row, input);
    return row;
  });
}

export async function deleteBookNote(id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase.from("book_notes").delete().eq("id", id);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.book_notes = store.book_notes.filter((n) => n.id !== id);
  });
}
