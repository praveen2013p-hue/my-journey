/**
 * One-time conversion of Family Vault data written before Dec 2026: plain
 * notes / nominee / contact details become "enc:v1:" values, and plain
 * document files are replaced by encrypted copies. New data is already
 * encrypted on save, so this only touches older rows.
 *
 * Safety:
 *  - A full backup runs first; if it fails, nothing is changed.
 *  - Every value/file is encrypted, then read back and compared, BEFORE the
 *    old one is replaced. A mismatch stops the run.
 *  - Re-running is harmless: already-encrypted values/files are skipped.
 *  - The old plain file is removed only after its row points at the
 *    verified encrypted copy (the backup also holds the original).
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "../db/config";
import { mutateStore, readStore } from "../db/local-store";
import type { VaultContactRow, VaultDocumentRow, VaultItemRow } from "../db/schema-types";
import { listAllVaultDocuments, setVaultDocumentStoragePath } from "../db/vault-documents";
import { runBackup } from "../backup/run";
import { isSealed, openText, sealText } from "./encryption";
import {
  deleteVaultDocument,
  downloadVaultDocumentBytes,
  ENCRYPTED_FILE_SUFFIX,
  isEncryptedStoragePath,
  uploadVaultDocument,
} from "./storage";

const ITEM_FIELDS = ["nominee", "notes"] as const;
const CONTACT_FIELDS = ["phone", "email", "notes"] as const;

export interface VaultEncryptionStatus {
  plainItemFields: number;
  plainContactFields: number;
  plainDocuments: number;
}

async function rawRows(): Promise<{ items: VaultItemRow[]; contacts: VaultContactRow[] }> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const [items, contacts] = await Promise.all([
      supabase.from("vault_items").select("*"),
      supabase.from("vault_contacts").select("*"),
    ]);
    if (items.error) throw items.error;
    if (contacts.error) throw contacts.error;
    return { items: items.data as VaultItemRow[], contacts: contacts.data as VaultContactRow[] };
  }
  const store = await readStore();
  return { items: store.vault_items, contacts: store.vault_contacts };
}

const needsSealing = (v: string | null | undefined) => typeof v === "string" && v !== "" && !isSealed(v);

export async function getVaultEncryptionStatus(): Promise<VaultEncryptionStatus> {
  const [{ items, contacts }, docs] = await Promise.all([rawRows(), listAllVaultDocuments()]);
  return {
    plainItemFields: items.reduce((n, r) => n + ITEM_FIELDS.filter((f) => needsSealing(r[f])).length, 0),
    plainContactFields: contacts.reduce((n, r) => n + CONTACT_FIELDS.filter((f) => needsSealing(r[f])).length, 0),
    plainDocuments: docs.filter((d) => !isEncryptedStoragePath(d.storage_path)).length,
  };
}

async function sealAndVerify(value: string): Promise<string> {
  const sealed = (await sealText(value)) as string;
  if ((await openText(sealed)) !== value) throw new Error("Encryption check failed - nothing more was changed.");
  return sealed;
}

async function writeRaw(table: "vault_items" | "vault_contacts", id: string, patch: Record<string, string>): Promise<void> {
  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseServiceClient().from(table).update(patch).eq("id", id);
    if (error) throw error;
    return;
  }
  await mutateStore((store) => {
    const row = (store[table] as Array<{ id: string }>).find((r) => r.id === id);
    if (row) Object.assign(row, patch);
  });
}

export interface EncryptExistingResult {
  ok: boolean;
  backupFile?: string;
  fieldsEncrypted: number;
  documentsEncrypted: number;
  error?: string;
}

export async function encryptExistingVaultData(): Promise<EncryptExistingResult> {
  const backup = await runBackup();
  if (!backup.ok) {
    return { ok: false, fieldsEncrypted: 0, documentsEncrypted: 0, error: `Backup failed first, nothing changed: ${backup.error}` };
  }
  let fieldsEncrypted = 0;
  let documentsEncrypted = 0;
  try {
    const { items, contacts } = await rawRows();
    for (const row of items) {
      const patch: Record<string, string> = {};
      for (const f of ITEM_FIELDS) if (needsSealing(row[f])) patch[f] = await sealAndVerify(row[f] as string);
      if (Object.keys(patch).length) {
        await writeRaw("vault_items", row.id, patch);
        fieldsEncrypted += Object.keys(patch).length;
      }
    }
    for (const row of contacts) {
      const patch: Record<string, string> = {};
      for (const f of CONTACT_FIELDS) if (needsSealing(row[f])) patch[f] = await sealAndVerify(row[f] as string);
      if (Object.keys(patch).length) {
        await writeRaw("vault_contacts", row.id, patch);
        fieldsEncrypted += Object.keys(patch).length;
      }
    }

    const docs: VaultDocumentRow[] = await listAllVaultDocuments();
    for (const doc of docs) {
      if (isEncryptedStoragePath(doc.storage_path)) continue;
      const original = await downloadVaultDocumentBytes(doc.storage_path);
      const newPath = `${doc.storage_path}${ENCRYPTED_FILE_SUFFIX}`;
      await uploadVaultDocument(newPath, original, doc.content_type);
      const check = await downloadVaultDocumentBytes(newPath);
      if (!check.equals(original)) throw new Error(`Encrypted copy of "${doc.title}" didn't match - original kept.`);
      await setVaultDocumentStoragePath(doc.id, newPath);
      await deleteVaultDocument(doc.storage_path);
      documentsEncrypted++;
    }
    return { ok: true, backupFile: backup.file, fieldsEncrypted, documentsEncrypted };
  } catch (err) {
    return {
      ok: false,
      backupFile: backup.file,
      fieldsEncrypted,
      documentsEncrypted,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
