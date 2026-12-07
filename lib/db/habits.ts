/**
 * Repository for `habits` + `habit_completions` (Personal Space's Habits
 * tab, direct ask: "your habit... type plan"). Private per-user, same dual
 * Supabase/local-store pattern as `life-entries.ts`/`books.ts`.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { HabitCompletionRow, HabitFrequency, HabitRow } from "./schema-types";

/** Active habits only, oldest first - matches how a list of daily/weekly commitments is normally read. */
export async function listHabits(userId: string): Promise<HabitRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("habits")
      .select("*")
      .eq("user_id", userId)
      .eq("archived", false)
      .order("created_at", { ascending: true });
    if (error) throw error;
    return data as HabitRow[];
  }
  const store = await readStore();
  return store.habits
    .filter((h) => h.user_id === userId && !h.archived)
    .sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
}

export async function createHabit(userId: string, name: string, frequency: HabitFrequency): Promise<HabitRow> {
  const row = { user_id: userId, name, frequency, archived: false };
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("habits").insert(row).select().single();
    if (error) throw error;
    return data as HabitRow;
  }
  return mutateStore((store) => {
    const full: HabitRow = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row };
    store.habits.push(full);
    return full;
  });
}

/** Archives rather than hard-deletes, so past completions (and any streak history) stay intact - same spirit as Mutual Fund profiles. */
export async function archiveHabit(userId: string, id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase.from("habits").update({ archived: true }).eq("id", id).eq("user_id", userId);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    const row = store.habits.find((h) => h.id === id && h.user_id === userId);
    if (row) row.archived = true;
  });
}

/** Every completion for this user, across every habit - callers group by habit_id client-side (same convention as listLifeEntries/listAllPersonalNotes). */
export async function listAllHabitCompletions(userId: string): Promise<HabitCompletionRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("habit_completions").select("*").eq("user_id", userId);
    if (error) throw error;
    return data as HabitCompletionRow[];
  }
  const store = await readStore();
  return store.habit_completions.filter((c) => c.user_id === userId);
}

/** Idempotent - completing an already-completed period is a no-op, not a duplicate row (the `unique (habit_id, period_key)` constraint; the local store mirrors that by hand). */
export async function markHabitComplete(userId: string, habitId: string, periodKey: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase
      .from("habit_completions")
      .upsert({ habit_id: habitId, user_id: userId, period_key: periodKey }, { onConflict: "habit_id,period_key" });
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    const exists = store.habit_completions.some(
      (c) => c.habit_id === habitId && c.user_id === userId && c.period_key === periodKey,
    );
    if (exists) return;
    store.habit_completions.push({
      id: crypto.randomUUID(),
      habit_id: habitId,
      user_id: userId,
      period_key: periodKey,
      created_at: new Date().toISOString(),
    });
  });
}

export async function unmarkHabitComplete(userId: string, habitId: string, periodKey: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase
      .from("habit_completions")
      .delete()
      .eq("habit_id", habitId)
      .eq("user_id", userId)
      .eq("period_key", periodKey);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.habit_completions = store.habit_completions.filter(
      (c) => !(c.habit_id === habitId && c.user_id === userId && c.period_key === periodKey),
    );
  });
}
