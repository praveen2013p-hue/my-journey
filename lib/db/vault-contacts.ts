/**
 * Repository for `vault_contacts` (Family Vault's "who to call" list -
 * DECISIONS.md). Shared across both accounts, same as vault_items - no
 * user_id scoping.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { VaultContactRow } from "./schema-types";
import { openText, sealText } from "../vault/encryption";

/** phone, email and notes are stored encrypted ("enc:v1:..."); callers always see plain text. */
async function openRow(row: VaultContactRow): Promise<VaultContactRow> {
  const [phone, email, notes] = await Promise.all([openText(row.phone), openText(row.email), openText(row.notes)]);
  return { ...row, phone, email, notes };
}

async function sealFields<T extends { phone?: string | null; email?: string | null; notes?: string | null }>(input: T): Promise<T> {
  const out = { ...input };
  if (input.phone !== undefined) out.phone = await sealText(input.phone);
  if (input.email !== undefined) out.email = await sealText(input.email);
  if (input.notes !== undefined) out.notes = await sealText(input.notes);
  return out;
}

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
    return Promise.all((data as VaultContactRow[]).map(openRow));
  }
  const store = await readStore();
  return Promise.all([...store.vault_contacts].sort((a, b) => a.name.localeCompare(b.name)).map(openRow));
}

export async function createVaultContact(
  createdByUserId: string,
  input: VaultContactInput,
): Promise<VaultContactRow> {
  const now = new Date().toISOString();
  const row = { ...(await sealFields(input)), created_by_user_id: createdByUserId };

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("vault_contacts").insert(row).select().single();
    if (error) throw error;
    return openRow(data as VaultContactRow);
  }
  const created = await mutateStore((store) => {
    const full: VaultContactRow = { id: crypto.randomUUID(), created_at: now, updated_at: now, ...row };
    store.vault_contacts.push(full);
    return { ...full };
  });
  return openRow(created);
}

export async function updateVaultContact(
  id: string,
  input: VaultContactUpdateInput,
): Promise<VaultContactRow | null> {
  const patch = { ...(await sealFields(input)), updated_at: new Date().toISOString() };
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("vault_contacts").update(patch).eq("id", id).select().maybeSingle();
    if (error) throw error;
    return data ? openRow(data as VaultContactRow) : null;
  }
  const updated = await mutateStore((store) => {
    const row = store.vault_contacts.find((c) => c.id === id);
    if (!row) return null;
    Object.assign(row, patch);
    return { ...row };
  });
  return updated ? openRow(updated) : null;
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
