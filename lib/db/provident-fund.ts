/**
 * Repository for the Provident Fund page (direct ask, migration 0033):
 * `pf_entries` (contributions, withdrawals, opening balance) and
 * `pf_interest_rates` (one rate per financial year). Private per-user,
 * same dual Supabase/local-store pattern as `zerodha.ts`.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { PfEntryRow, PfInterestRateRow } from "./schema-types";

export type PfEntryInput = Pick<
  PfEntryRow,
  "month" | "kind" | "employee_amount" | "employer_amount" | "withdrawal_amount" | "note"
>;

function normalize(row: PfEntryRow): PfEntryRow {
  return {
    ...row,
    month: String(row.month).slice(0, 10),
    employee_amount: Number(row.employee_amount),
    employer_amount: Number(row.employer_amount),
    withdrawal_amount: Number(row.withdrawal_amount),
  };
}

const byMonth = (a: PfEntryRow, b: PfEntryRow) =>
  a.month < b.month ? -1 : a.month > b.month ? 1 : a.created_at < b.created_at ? -1 : 1;

/** Oldest month first. */
export async function listPfEntries(userId: string): Promise<PfEntryRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("pf_entries")
      .select("*")
      .eq("user_id", userId)
      .order("month", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) throw error;
    return (data as PfEntryRow[]).map(normalize);
  }
  const store = await readStore();
  return store.pf_entries.filter((r) => r.user_id === userId).map(normalize).sort(byMonth);
}

/** Several rows at once, so "repeat for the next N months" is one save. */
export async function createPfEntries(userId: string, inputs: PfEntryInput[]): Promise<PfEntryRow[]> {
  const rows = inputs.map((input) => ({ user_id: userId, ...input }));
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("pf_entries").insert(rows).select();
    if (error) throw error;
    return (data as PfEntryRow[]).map(normalize);
  }
  return mutateStore((store) => {
    const now = new Date().toISOString();
    const full = rows.map((row): PfEntryRow => ({ id: crypto.randomUUID(), created_at: now, updated_at: now, ...row }));
    store.pf_entries.push(...full);
    return full.map(normalize);
  });
}

export async function updatePfEntry(userId: string, id: string, input: PfEntryInput): Promise<PfEntryRow | null> {
  const patch = { ...input, updated_at: new Date().toISOString() };
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
      .from("pf_entries")
      .update(patch)
      .eq("id", id)
      .eq("user_id", userId)
      .select()
      .maybeSingle();
    if (error) throw error;
    return data ? normalize(data as PfEntryRow) : null;
  }
  return mutateStore((store) => {
    const row = store.pf_entries.find((r) => r.id === id && r.user_id === userId);
    if (!row) return null;
    Object.assign(row, patch);
    return normalize(row);
  });
}

export async function deletePfEntry(userId: string, id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase.from("pf_entries").delete().eq("id", id).eq("user_id", userId);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.pf_entries = store.pf_entries.filter((r) => !(r.id === id && r.user_id === userId));
  });
}

/** The user's own rates, keyed by the year each financial year starts. */
export async function listPfRates(userId: string): Promise<Record<number, number>> {
  let rows: Pick<PfInterestRateRow, "fy_start" | "rate_pct">[];
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("pf_interest_rates").select("fy_start, rate_pct").eq("user_id", userId);
    if (error) throw error;
    rows = data as PfInterestRateRow[];
  } else {
    const store = await readStore();
    rows = store.pf_interest_rates.filter((r) => r.user_id === userId);
  }
  return Object.fromEntries(rows.map((r) => [Number(r.fy_start), Number(r.rate_pct)]));
}

/**
 * Saves the rates shown in the editor. A null rate clears the user's own
 * value so that year falls back to EPFO's declared rate again.
 */
export async function savePfRates(userId: string, rates: Array<{ fy_start: number; rate_pct: number | null }>): Promise<void> {
  const now = new Date().toISOString();
  const set = rates.filter((r): r is { fy_start: number; rate_pct: number } => r.rate_pct !== null);
  const cleared = rates.filter((r) => r.rate_pct === null).map((r) => r.fy_start);
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    if (set.length) {
      const { error } = await supabase
        .from("pf_interest_rates")
        .upsert(set.map((r) => ({ user_id: userId, ...r, updated_at: now })), { onConflict: "user_id,fy_start" });
      if (error) throw error;
    }
    if (cleared.length) {
      const { error } = await supabase.from("pf_interest_rates").delete().eq("user_id", userId).in("fy_start", cleared);
      if (error) throw error;
    }
    return;
  }
  await mutateStore((store) => {
    store.pf_interest_rates = store.pf_interest_rates.filter(
      (r) => !(r.user_id === userId && rates.some((x) => x.fy_start === r.fy_start)),
    );
    store.pf_interest_rates.push(...set.map((r) => ({ user_id: userId, ...r, updated_at: now })));
  });
}
