/**
 * Repository for `life_entries` - Personal Space's 5 simple tabs (Travel,
 * Wishlist, Dream, Life, Things to Experience; direct ask). Private to
 * one user, same per-user convention as books/personal_notes.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { LifeEntryCategory, LifeEntryRow } from "./schema-types";

export interface CreateLifeEntryInput {
  category: LifeEntryCategory;
  title: string;
  note: string | null;
  location: string | null;
  start_date: string | null;
  end_date: string | null;
  cost: number | null;
  photo_url: string | null;
  price: number | null;
  link: string | null;
  priority: "low" | "medium" | "high" | null;
  category_tag: string | null;
  target_date: string | null;
}

/** Every category for this user, oldest first - the Home tab and each category view re-sort/group client-side. */
export async function listLifeEntries(userId: string): Promise<LifeEntryRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("life_entries")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return data as LifeEntryRow[];
  }
  const store = await readStore();
  return store.life_entries
    .filter((e) => e.user_id === userId)
    .sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
}

export async function createLifeEntry(userId: string, input: CreateLifeEntryInput): Promise<LifeEntryRow> {
  const row = { user_id: userId, done: false, ...input };
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("life_entries").insert(row).select().single();
    if (error) throw error;
    return data as LifeEntryRow;
  }
  return mutateStore((store) => {
    const full: LifeEntryRow = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row };
    store.life_entries.push(full);
    return full;
  });
}

export type LifeEntryUpdateInput = Partial<
  Pick<
    LifeEntryRow,
    | "title"
    | "note"
    | "done"
    | "location"
    | "start_date"
    | "end_date"
    | "cost"
    | "photo_url"
    | "price"
    | "link"
    | "priority"
    | "category_tag"
    | "target_date"
  >
>;

export async function updateLifeEntry(
  userId: string,
  id: string,
  input: LifeEntryUpdateInput,
): Promise<LifeEntryRow | null> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("life_entries")
      .update(input)
      .eq("id", id)
      .eq("user_id", userId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return (data as LifeEntryRow) ?? null;
  }
  return mutateStore((store) => {
    const row = store.life_entries.find((e) => e.id === id && e.user_id === userId);
    if (!row) return null;
    Object.assign(row, input);
    return row;
  });
}

export async function deleteLifeEntry(userId: string, id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase.from("life_entries").delete().eq("id", id).eq("user_id", userId);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.life_entries = store.life_entries.filter((e) => !(e.id === id && e.user_id === userId));
  });
}
