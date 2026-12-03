/**
 * Repository for `personal_notes` (Personal Space feature, direct ask).
 * Private to one user, scoped by `user_id`. `book_id` is optional - only
 * set when the note is actually about a book.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { PersonalNoteRow } from "./schema-types";

export interface CreatePersonalNoteInput {
  book_id: string | null;
  insight: string;
  page_ref: string | null;
  strategy_tag_name: string | null;
}

/** Every note for this user, oldest first - callers needing "by book" or "newest first" re-sort/group client-side. */
export async function listAllPersonalNotes(userId: string): Promise<PersonalNoteRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("personal_notes")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return data as PersonalNoteRow[];
  }
  const store = await readStore();
  return store.personal_notes
    .filter((n) => n.user_id === userId)
    .sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
}

export async function createPersonalNote(userId: string, input: CreatePersonalNoteInput): Promise<PersonalNoteRow> {
  const row = { user_id: userId, ...input };
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("personal_notes").insert(row).select().single();
    if (error) throw error;
    return data as PersonalNoteRow;
  }
  return mutateStore((store) => {
    const full: PersonalNoteRow = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row };
    store.personal_notes.push(full);
    return full;
  });
}

export type PersonalNoteUpdateInput = Partial<Pick<PersonalNoteRow, "insight" | "page_ref" | "strategy_tag_name">>;

export async function updatePersonalNote(
  userId: string,
  id: string,
  input: PersonalNoteUpdateInput,
): Promise<PersonalNoteRow | null> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("personal_notes")
      .update(input)
      .eq("id", id)
      .eq("user_id", userId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return (data as PersonalNoteRow) ?? null;
  }
  return mutateStore((store) => {
    const row = store.personal_notes.find((n) => n.id === id && n.user_id === userId);
    if (!row) return null;
    Object.assign(row, input);
    return row;
  });
}

export async function deletePersonalNote(userId: string, id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase.from("personal_notes").delete().eq("id", id).eq("user_id", userId);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.personal_notes = store.personal_notes.filter((n) => !(n.id === id && n.user_id === userId));
  });
}
