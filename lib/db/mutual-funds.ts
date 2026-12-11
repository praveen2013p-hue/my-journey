/**
 * Repository for `mutual_fund_entries` - the manual, month-by-month
 * mutual fund tracker that replaces the user's Google Sheet
 * (DECISIONS.md). Scoped by (userId, profileId): each user can track
 * more than one family member's portfolio ("Self", "Wife", ...), each
 * with its own independent month-by-month history.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { MutualFundEntryRow } from "./schema-types";

export interface UpsertMutualFundEntryInput {
  /** yyyy-mm-01 */
  month: string;
  amount_added: number;
  sip_amount: number | null;
  lumpsum_amount: number | null;
  stp_amount: number | null;
  other_amount: number | null;
  withdrawal: number;
  planned_amount: number | null;
  current_value: number;
  notes: string | null;
  negative_amount_note: string | null;
}

export async function listMutualFundEntries(userId: string, profileId: string): Promise<MutualFundEntryRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("mutual_fund_entries")
      .select("*")
      .eq("user_id", userId)
      .eq("profile_id", profileId)
      .order("month", { ascending: true });
    if (error) throw error;
    return data as MutualFundEntryRow[];
  }
  const store = await readStore();
  return store.mutual_fund_entries
    .filter((e) => e.user_id === userId && e.profile_id === profileId)
    .sort((a, b) => (a.month < b.month ? -1 : 1));
}

/**
 * Every entry of every profile in ONE query, grouped by profile id (same
 * month order as listMutualFundEntries). Net Worth / Dashboard use this so
 * they don't wait for the profile list before asking for entries.
 */
export async function listMutualFundEntriesByProfile(userId: string): Promise<Map<string, MutualFundEntryRow[]>> {
  let rows: MutualFundEntryRow[];
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("mutual_fund_entries")
      .select("*")
      .eq("user_id", userId)
      .order("month", { ascending: true });
    if (error) throw error;
    rows = data as MutualFundEntryRow[];
  } else {
    const store = await readStore();
    rows = store.mutual_fund_entries
      .filter((e) => e.user_id === userId)
      .sort((a, b) => (a.month < b.month ? -1 : 1));
  }
  const byProfile = new Map<string, MutualFundEntryRow[]>();
  for (const row of rows) {
    const list = byProfile.get(row.profile_id);
    if (list) list.push(row);
    else byProfile.set(row.profile_id, [row]);
  }
  return byProfile;
}

export async function getMutualFundEntryById(userId: string, id: string): Promise<MutualFundEntryRow | null> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("mutual_fund_entries")
      .select("*")
      .eq("id", id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw error;
    return (data as MutualFundEntryRow) ?? null;
  }
  const store = await readStore();
  return store.mutual_fund_entries.find((e) => e.id === id && e.user_id === userId) ?? null;
}

/**
 * Creates this profile's entry for this month, or updates it if one
 * already exists - at most one entry per profile per month (BRIEF-style
 * invariant, enforced by the `unique (user_id, profile_id, month)`
 * constraint in Supabase too).
 */
export async function upsertMutualFundEntry(
  userId: string,
  profileId: string,
  input: UpsertMutualFundEntryInput,
): Promise<MutualFundEntryRow> {
  const updated_at = new Date().toISOString();

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("mutual_fund_entries")
      .upsert(
        { user_id: userId, profile_id: profileId, ...input, updated_at },
        { onConflict: "user_id,profile_id,month" },
      )
      .select()
      .single();
    if (error) throw error;
    return data as MutualFundEntryRow;
  }

  return mutateStore((store) => {
    const idx = store.mutual_fund_entries.findIndex(
      (e) => e.user_id === userId && e.profile_id === profileId && e.month === input.month,
    );
    if (idx >= 0) {
      const row = { ...store.mutual_fund_entries[idx], ...input, updated_at };
      store.mutual_fund_entries[idx] = row;
      return row;
    }
    const row: MutualFundEntryRow = {
      id: crypto.randomUUID(),
      user_id: userId,
      profile_id: profileId,
      ...input,
      created_at: updated_at,
      updated_at,
    };
    store.mutual_fund_entries.push(row);
    return row;
  });
}

export type MutualFundEntryUpdateInput = Partial<
  Pick<
    MutualFundEntryRow,
    | "amount_added"
    | "sip_amount"
    | "lumpsum_amount"
    | "stp_amount"
    | "other_amount"
    | "withdrawal"
    | "planned_amount"
    | "current_value"
    | "notes"
    | "negative_amount_note"
  >
>;

export async function updateMutualFundEntry(
  userId: string,
  id: string,
  input: MutualFundEntryUpdateInput,
): Promise<MutualFundEntryRow | null> {
  const updated_at = new Date().toISOString();

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("mutual_fund_entries")
      .update({ ...input, updated_at })
      .eq("id", id)
      .eq("user_id", userId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return (data as MutualFundEntryRow) ?? null;
  }

  return mutateStore((store) => {
    const row = store.mutual_fund_entries.find((e) => e.id === id && e.user_id === userId);
    if (!row) return null;
    Object.assign(row, input, { updated_at });
    return row;
  });
}

export async function deleteMutualFundEntry(userId: string, id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase.from("mutual_fund_entries").delete().eq("id", id).eq("user_id", userId);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.mutual_fund_entries = store.mutual_fund_entries.filter((e) => !(e.id === id && e.user_id === userId));
  });
}
