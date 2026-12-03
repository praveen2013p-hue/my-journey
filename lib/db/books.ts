/**
 * Repository for `books` (Book Notes feature, direct ask). Shared between
 * both allowed users - not per-user, same dual Supabase/local-store
 * pattern as every other repository in `lib/db/`.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { BookRow, BookStatus } from "./schema-types";

export interface CreateBookInput {
  title: string;
  author: string | null;
  status: BookStatus | null;
  created_by: string | null;
}

/** Newest first - the order a "recently added" list wants. */
export async function listBooks(): Promise<BookRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("books").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    return data as BookRow[];
  }
  const store = await readStore();
  return [...store.books].sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

export async function createBook(input: CreateBookInput): Promise<BookRow> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("books").insert(input).select().single();
    if (error) throw error;
    return data as BookRow;
  }
  return mutateStore((store) => {
    const row: BookRow = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...input };
    store.books.push(row);
    return row;
  });
}

export type BookUpdateInput = Partial<Pick<BookRow, "title" | "author" | "status">>;

export async function updateBook(id: string, input: BookUpdateInput): Promise<BookRow | null> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("books").update(input).eq("id", id).select().maybeSingle();
    if (error) throw error;
    return (data as BookRow) ?? null;
  }
  return mutateStore((store) => {
    const row = store.books.find((b) => b.id === id);
    if (!row) return null;
    Object.assign(row, input);
    return row;
  });
}

/** Deletes the book and every note under it (schema's `on delete cascade`). */
export async function deleteBook(id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase.from("books").delete().eq("id", id);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.books = store.books.filter((b) => b.id !== id);
    store.book_notes = store.book_notes.filter((n) => n.book_id !== id);
  });
}
