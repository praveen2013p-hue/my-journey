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
  genre: string | null;
  total_pages: number | null;
  /** A back entry's own read date (see lib/personal-space/read-date.ts); defaults to now when created as finished. */
  finished_at?: string | null;
  /** Only sent when a cover was found or chosen, so adding a book never depends on the column. */
  cover_url?: string | null;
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
  const { cover_url, ...rest } = input;
  const row = {
    user_id: userId,
    ...rest,
    ...(cover_url ? { cover_url } : {}),
    rating: null,
    review: null,
    key_takeaway: null,
    current_page: null,
    finished_at: input.finished_at ?? (input.status === "finished" ? new Date().toISOString() : null),
  };
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("books").insert(row).select().single();
    if (error) throw error;
    return data as BookRow;
  }
  return mutateStore((store) => {
    const full: BookRow = { id: crypto.randomUUID(), created_at: new Date().toISOString(), cover_url: null, ...row };
    store.books.push(full);
    return full;
  });
}

export type BookUpdateInput = Partial<
  Pick<
    BookRow,
    | "title"
    | "author"
    | "status"
    | "rating"
    | "review"
    | "key_takeaway"
    | "genre"
    | "current_page"
    | "total_pages"
    | "finished_at"
    | "cover_url"
  >
>;

/**
 * Sets `finished_at` the first time status becomes 'finished' (never
 * overwritten again after that, even if status later changes away and
 * back) - the timestamp the reading-stats panel groups by. An explicit
 * finished_at in the update (the "when did I read it" picker) always wins.
 */
function withFinishedAt(current: Pick<BookRow, "status" | "finished_at">, input: BookUpdateInput) {
  if (input.finished_at !== undefined) return input;
  if (input.status === "finished" && current.status !== "finished" && !current.finished_at) {
    return { ...input, finished_at: new Date().toISOString() };
  }
  return input;
}

export async function updateBook(userId: string, id: string, input: BookUpdateInput): Promise<BookRow | null> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data: existing, error: fetchError } = await supabase
      .from("books")
      .select("status, finished_at")
      .eq("id", id)
      .eq("user_id", userId)
      .maybeSingle();
    if (fetchError) throw fetchError;
    if (!existing) return null;

    const patch = withFinishedAt(existing, input);
    const { data, error } = await supabase
      .from("books")
      .update(patch)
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
    Object.assign(row, withFinishedAt(row, input));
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
