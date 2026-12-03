/**
 * Repository for `books` (Personal Space feature, direct ask). Private to
 * one user - same per-user dual Supabase/local-store pattern as every
 * other per-user repository in `lib/db/`.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { BookRow, BookStatus } from "./schema-types";

export interface CreateBookInput {
  title: string;
  author: string | null;
  status: BookStatus | null;
}

/** Newest first - the order a "recently added" list wants. */
export async function listBooks(userId: string): Promise<BookRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("books")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data as BookRow[];
  }
  const store = await readStore();
  return store.books
    .filter((b) => b.user_id === userId)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

export async function createBook(userId: string, input: CreateBookInput): Promise<BookRow> {
  const row = { user_id: userId, ...input };
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("books").insert(row).select().single();
    if (error) throw error;
    return data as BookRow;
  }
  return mutateStore((store) => {
    const full: BookRow = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row };
    store.books.push(full);
    return full;
  });
}

export type BookUpdateInput = Partial<Pick<BookRow, "title" | "author" | "status">>;

export async function updateBook(userId: string, id: string, input: BookUpdateInput): Promise<BookRow | null> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("books")
      .update(input)
      .eq("id", id)
      .eq("user_id", userId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return (data as BookRow) ?? null;
  }
  return mutateStore((store) => {
    const row = store.books.find((b) => b.id === id && b.user_id === userId);
    if (!row) return null;
    Object.assign(row, input);
    return row;
  });
}

/** Deletes the book and every note under it (schema's `on delete cascade`). */
export async function deleteBook(userId: string, id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase.from("books").delete().eq("id", id).eq("user_id", userId);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.books = store.books.filter((b) => !(b.id === id && b.user_id === userId));
    store.personal_notes = store.personal_notes.filter((n) => !(n.book_id === id && n.user_id === userId));
  });
}
