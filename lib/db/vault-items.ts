/**
 * Repository for `vault_items` (Family Vault - DECISIONS.md). Shared
 * across both accounts, not per-user: every list/update/delete here is
 * unscoped by user_id on purpose (unlike every other repo in lib/db) -
 * `createdByUserId` is recorded for audit only.
 *
 * The plaintext policy/account/loan number never touches Supabase (or the
 * local store) - callers pass `identifier` in, this module encrypts it
 * before the row is written, and only `revealVaultItemIdentifier`
 * decrypts it back out, on demand.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "./config";
import { mutateStore, readStore } from "./local-store";
import type { VaultItemCategory, VaultItemRow } from "./schema-types";
import { decryptVaultField, encryptVaultField, openText, sealText } from "../vault/encryption";

/** nominee + notes are stored encrypted ("enc:v1:..."); callers always see plain text. */
async function openRow(row: VaultItemRow): Promise<VaultItemRow> {
  const [nominee, notes] = await Promise.all([openText(row.nominee), openText(row.notes)]);
  return { ...row, nominee, notes };
}

async function sealFields<T extends { nominee?: string | null; notes?: string | null }>(input: T): Promise<T> {
  const out = { ...input };
  if (input.nominee !== undefined) out.nominee = await sealText(input.nominee);
  if (input.notes !== undefined) out.notes = await sealText(input.notes);
  return out;
}
import { deleteVaultDocument } from "../vault/storage";
import { deleteVaultDocumentRow, listVaultDocuments } from "./vault-documents";

export interface VaultItemInput {
  category: VaultItemCategory;
  owner_label: string;
  title: string;
  institution: string;
  sub_kind: string | null;
  /** Plaintext in, encrypted before storage. Omit/undefined on update to leave the stored value unchanged; null to clear it. */
  identifier?: string | null;
  amount_primary: number | null;
  amount_secondary: number | null;
  frequency: VaultItemRow["frequency"];
  due_date: string | null;
  nominee: string | null;
  notes: string | null;
}

export type VaultItemUpdateInput = Partial<VaultItemInput>;

/** Every record, newest first - the page groups/sorts by category client-side. */
export async function listVaultItems(): Promise<VaultItemRow[]> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("vault_items").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    return Promise.all((data as VaultItemRow[]).map(openRow));
  }
  const store = await readStore();
  return Promise.all([...store.vault_items].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).map(openRow));
}

export async function getVaultItem(id: string): Promise<VaultItemRow | null> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("vault_items").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? openRow(data as VaultItemRow) : null;
  }
  const store = await readStore();
  const row = store.vault_items.find((i) => i.id === id);
  return row ? openRow(row) : null;
}

export async function createVaultItem(createdByUserId: string, input: VaultItemInput): Promise<VaultItemRow> {
  const { identifier, ...plainRest } = input;
  const rest = await sealFields(plainRest);
  const identifier_enc = identifier ? await encryptVaultField(identifier) : null;
  const now = new Date().toISOString();
  const row = { ...rest, identifier_enc, created_by_user_id: createdByUserId };

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("vault_items").insert(row).select().single();
    if (error) throw error;
    return openRow(data as VaultItemRow);
  }
  const created = await mutateStore((store) => {
    const full: VaultItemRow = { id: crypto.randomUUID(), created_at: now, updated_at: now, ...row };
    store.vault_items.push(full);
    return { ...full };
  });
  return openRow(created);
}

export async function updateVaultItem(id: string, input: VaultItemUpdateInput): Promise<VaultItemRow | null> {
  const { identifier, ...plainRest } = input;
  const rest = await sealFields(plainRest);
  const patch: Record<string, unknown> = { ...rest, updated_at: new Date().toISOString() };
  if (identifier !== undefined) {
    patch.identifier_enc = identifier ? await encryptVaultField(identifier) : null;
  }

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.from("vault_items").update(patch).eq("id", id).select().maybeSingle();
    if (error) throw error;
    return data ? openRow(data as VaultItemRow) : null;
  }
  const updated = await mutateStore((store) => {
    const row = store.vault_items.find((i) => i.id === id);
    if (!row) return null;
    Object.assign(row, patch);
    return { ...row };
  });
  return updated ? openRow(updated) : null;
}

/**
 * Supabase's `on delete cascade` (migration 0023) removes an attached
 * document's DB row for free, but never its storage blob - and the local
 * JSON store has no cascade at all. Deleting each attached document
 * through the same path app/api/vault/documents/[id] uses keeps both
 * backends (and both the blob and the row) in sync, so deleting an item
 * never leaves an orphaned file behind.
 */
export async function deleteVaultItem(id: string): Promise<void> {
  const documents = await listVaultDocuments(id);
  for (const document of documents) {
    await deleteVaultDocument(document.storage_path);
    await deleteVaultDocumentRow(document.id);
  }

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase.from("vault_items").delete().eq("id", id);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    store.vault_items = store.vault_items.filter((i) => i.id !== id);
  });
}

/** Decrypts the stored policy/account number for an explicit "reveal" action. Returns null if the item has none. */
export async function revealVaultItemIdentifier(id: string): Promise<string | null> {
  const item = await getVaultItem(id);
  if (!item?.identifier_enc) return null;
  return decryptVaultField(item.identifier_enc);
}
