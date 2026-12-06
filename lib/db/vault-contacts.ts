/**
 * Repository for `vault_contacts` (Family Vault's "who to call" list -
 * DECISIONS.md). Shared across both accounts, same as vault_items - no
 * user_id scoping.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { VaultContactRow } from "./schema-types";

export interface VaultContactInput {
  name: string;
  role: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
}

export type VaultContactUpdateInput = Partial<VaultContactInput>;

export async function listVaultContacts(): Promise<VaultContactRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("vault_contacts").select("*").order("name", { ascending: true });
    if (error) throw error;
    return data as VaultContactRow[];
  }
  const store = await readStore();
  return [...store.vault_contacts].sort((a, b) => a.name.localeCompare(b.name));
}

export async function createVaultContact(
  createdByUserId: string,
  input: VaultContactInput,
): Promise<VaultContactRow> {
  const now = new Date().toISOString();
  const row = { ...input, created_by_user_id: createdByUserId };

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("vault_contacts").insert(row).select().single();
    if (error) throw error;
    return data as VaultContactRow;
  }
  return mutateStore((store) => {
    const full: VaultContactRow = { id: crypto.randomUUID(), created_at: now, updated_at: now, ...row };
    store.vault_contacts.push(full);
    return full;
  });
}

export async function updateVaultContact(
  id: string,
  input: VaultContactUpdateInput,
): Promise<VaultContactRow | null> {
  const patch = { ...input, updated_at: new Date().toISOString() };
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("vault_contacts").update(patch).eq("id", id).select().maybeSingle();
    if (error) throw error;
    return (data as VaultContactRow) ?? null;
  }
  return mutateStore((store) => {
    const row = store.vault_contacts.find((c) => c.id === id);
    if (!row) return null;
    Object.assign(row, patch);
    return row;
  });
}

export async function deleteVaultContact(id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase.from("vault_contacts").delete().eq("id", id);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.vault_contacts = store.vault_contacts.filter((c) => c.id !== id);
  });
}
