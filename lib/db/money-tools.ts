/**
 * Repository for `money_goals` + `money_reminders` (migration 0038, Money
 * Tools page). Private per user, same dual Supabase / local-store pattern
 * as habits. While the migration is not applied yet, reads return
 * `available: false` instead of throwing so the page still opens.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { MoneyGoalRow, MoneyReminderRow } from "./schema-types";

/** True when Supabase says the table does not exist yet (migration not applied). */
export function isMissingTable(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  if (!e) return false;
  return e.code === "42P01" || e.code === "PGRST205" || /does not exist|schema cache|could not find the table/i.test(e.message ?? "");
}

export interface Listed<T> {
  rows: T[];
  /** False when the table is not created yet. */
  available: boolean;
}

export type MoneyGoalInput = Omit<MoneyGoalRow, "id" | "user_id" | "created_at">;
export type MoneyReminderInput = Omit<MoneyReminderRow, "id" | "user_id" | "created_at">;

export async function listMoneyGoals(userId: string): Promise<Listed<MoneyGoalRow>> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseServiceClient().from("money_goals").select("*").eq("user_id", userId).order("created_at", { ascending: true });
    if (error) {
      if (isMissingTable(error)) return { rows: [], available: false };
      throw error;
    }
    return { rows: data as MoneyGoalRow[], available: true };
  }
  const store = await readStore();
  return { rows: store.money_goals.filter((g) => g.user_id === userId).sort((a, b) => (a.created_at < b.created_at ? -1 : 1)), available: true };
}

export async function createMoneyGoal(userId: string, input: MoneyGoalInput): Promise<MoneyGoalRow> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseServiceClient().from("money_goals").insert({ user_id: userId, ...input }).select().single();
    if (error) throw error;
    return data as MoneyGoalRow;
  }
  return mutateStore((store) => {
    const row: MoneyGoalRow = { id: crypto.randomUUID(), user_id: userId, created_at: new Date().toISOString(), ...input };
    store.money_goals.push(row);
    return row;
  });
}

export async function updateMoneyGoal(userId: string, id: string, input: Partial<MoneyGoalInput>): Promise<void> {
  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseServiceClient().from("money_goals").update(input).eq("id", id).eq("user_id", userId);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    const row = store.money_goals.find((g) => g.id === id && g.user_id === userId);
    if (row) Object.assign(row, input);
  });
}

export async function deleteMoneyGoal(userId: string, id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseServiceClient().from("money_goals").delete().eq("id", id).eq("user_id", userId);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.money_goals = store.money_goals.filter((g) => !(g.id === id && g.user_id === userId));
  });
}

export async function listMoneyReminders(userId: string): Promise<Listed<MoneyReminderRow>> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseServiceClient().from("money_reminders").select("*").eq("user_id", userId).order("created_at", { ascending: true });
    if (error) {
      if (isMissingTable(error)) return { rows: [], available: false };
      throw error;
    }
    return { rows: data as MoneyReminderRow[], available: true };
  }
  const store = await readStore();
  return { rows: store.money_reminders.filter((r) => r.user_id === userId).sort((a, b) => (a.created_at < b.created_at ? -1 : 1)), available: true };
}

export async function createMoneyReminder(userId: string, input: MoneyReminderInput): Promise<MoneyReminderRow> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseServiceClient().from("money_reminders").insert({ user_id: userId, ...input }).select().single();
    if (error) throw error;
    return data as MoneyReminderRow;
  }
  return mutateStore((store) => {
    const row: MoneyReminderRow = { id: crypto.randomUUID(), user_id: userId, created_at: new Date().toISOString(), ...input };
    store.money_reminders.push(row);
    return row;
  });
}

export async function deleteMoneyReminder(userId: string, id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseServiceClient().from("money_reminders").delete().eq("id", id).eq("user_id", userId);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.money_reminders = store.money_reminders.filter((r) => !(r.id === id && r.user_id === userId));
  });
}
