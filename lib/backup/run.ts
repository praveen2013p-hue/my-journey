/**
 * Nightly backup (BRIEF.md §11): every table to one encrypted file, plus
 * each Family Vault document file copied once, into the private backup
 * store (lib/backup/store.ts). Keeps 30 days of daily files. Each run is
 * logged in backup_log, which Settings > Maintenance shows.
 *
 * Read-only on the database apart from the backup_log row - a backup never
 * changes app data.
 */

import { getSupabaseServiceClient, isSupabaseConfigured } from "../db/config";
import { mutateStore, readStore } from "../db/local-store";
import type { BackupLogRow, VaultDocumentRow } from "../db/schema-types";
import { downloadVaultDocumentBytes } from "../vault/storage";
import { encryptBackupBytes } from "./crypto";
import { getBackupStore } from "./store";
import { BACKUP_TABLES } from "./tables";

export const BACKUP_FORMAT = "my-journey-backup";
export const KEEP_DAYS = 30;
const DB_PREFIX = "backups/db/";
const DOC_PREFIX = "backups/vault-documents/";
const PAGE = 1000;

export interface BackupSnapshot {
  format: typeof BACKUP_FORMAT;
  version: 1;
  createdAt: string;
  counts: Record<string, number>;
  tables: Record<string, unknown[]>;
}

function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  return Boolean(error && (error.code === "PGRST205" || error.code === "42P01" || /schema cache|does not exist/i.test(error.message ?? "")));
}

/** Reads every table in full. A table that doesn't exist yet is recorded as empty, not an error. */
export async function collectSnapshot(): Promise<BackupSnapshot> {
  const tables: Record<string, unknown[]> = {};
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    await Promise.all(
      BACKUP_TABLES.map(async (table) => {
        const rows: unknown[] = [];
        for (let from = 0; ; from += PAGE) {
          const { data, error } = await supabase.from(table).select("*").range(from, from + PAGE - 1);
          if (isMissingTable(error)) break;
          if (error) throw new Error(`${table}: ${error.message}`);
          rows.push(...(data ?? []));
          if (!data || data.length < PAGE) break;
        }
        tables[table] = rows;
      }),
    );
  } else {
    const store = (await readStore()) as unknown as Record<string, unknown>;
    for (const table of BACKUP_TABLES) {
      const v = store[table];
      tables[table] = Array.isArray(v) ? v : v ? [v] : [];
    }
  }
  const counts = Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length]));
  return { format: BACKUP_FORMAT, version: 1, createdAt: new Date().toISOString(), counts, tables };
}

// ------------------------------------------------------------- backup_log

async function logStart(): Promise<number | null> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseServiceClient().from("backup_log").insert({}).select("id").single();
    if (error) {
      console.warn("[backup] could not write backup_log", error.message);
      return null;
    }
    return data.id as number;
  }
  return mutateStore((store) => {
    const id = (store._seq.backup_log ?? 0) + 1;
    store._seq.backup_log = id;
    store.backup_log.push({ id, started_at: new Date().toISOString(), finished_at: null, status: null, detail: null });
    return id;
  });
}

async function logFinish(id: number | null, status: "success" | "failure", detail: string): Promise<void> {
  if (id === null) return;
  const patch = { finished_at: new Date().toISOString(), status, detail: detail.slice(0, 1000) };
  if (isSupabaseConfigured()) {
    const { error } = await getSupabaseServiceClient().from("backup_log").update(patch).eq("id", id);
    if (error) console.warn("[backup] could not finish backup_log", error.message);
    return;
  }
  await mutateStore((store) => {
    const row = store.backup_log.find((r) => r.id === id);
    if (row) Object.assign(row, patch);
  });
}

export async function listBackupLog(limit = 7): Promise<BackupLogRow[]> {
  if (isSupabaseConfigured()) {
    const { data, error } = await getSupabaseServiceClient()
      .from("backup_log")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return data as BackupLogRow[];
  }
  const store = await readStore();
  return [...store.backup_log].sort((a, b) => (a.started_at < b.started_at ? 1 : -1)).slice(0, limit);
}

// ------------------------------------------------------------- the run

export interface BackupResult {
  ok: boolean;
  file?: string;
  rows?: number;
  bytes?: number;
  documentsCopied?: number;
  pruned?: number;
  error?: string;
}

export async function runBackup(now = new Date()): Promise<BackupResult> {
  const logId = await logStart();
  try {
    const store = getBackupStore();
    const snapshot = await collectSnapshot();
    const file = await encryptBackupBytes(new TextEncoder().encode(JSON.stringify(snapshot)));
    const pathname = `${DB_PREFIX}${now.toISOString().slice(0, 10)}.mjb`;
    await store.put(pathname, file);

    // Vault document files: copied once each (they never change - a new
    // upload is a new path), encrypted the same way.
    const docs = (snapshot.tables.vault_documents ?? []) as VaultDocumentRow[];
    let documentsCopied = 0;
    for (const doc of docs) {
      const target = `${DOC_PREFIX}${doc.storage_path}.mjb`;
      if (await store.exists(target)) continue;
      const bytes = await downloadVaultDocumentBytes(doc.storage_path);
      await store.put(target, await encryptBackupBytes(bytes));
      documentsCopied++;
    }

    // Keep the last KEEP_DAYS daily files. Document copies are kept (small, and
    // an old database file may still point at them).
    const cutoff = now.getTime() - KEEP_DAYS * 86_400_000;
    const old = (await store.list(DB_PREFIX)).filter((f) => f.uploadedAt.getTime() < cutoff).map((f) => f.pathname);
    await store.remove(old);

    const rows = Object.values(snapshot.counts).reduce((a, b) => a + b, 0);
    const detail = `${rows} rows in ${Object.keys(snapshot.counts).length} tables, ${Math.round(file.length / 1024)} KB, ${documentsCopied} new document file(s), ${old.length} old file(s) removed`;
    await logFinish(logId, "success", detail);
    return { ok: true, file: pathname, rows, bytes: file.length, documentsCopied, pruned: old.length };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[backup] failed", err);
    await logFinish(logId, "failure", message);
    return { ok: false, error: message };
  }
}

export async function listStoredBackups(): Promise<{ pathname: string; uploadedAt: string; size: number }[]> {
  const files = await getBackupStore().list(DB_PREFIX);
  return files
    .sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime())
    .map((f) => ({ pathname: f.pathname, uploadedAt: f.uploadedAt.toISOString(), size: f.size }));
}

export { DB_PREFIX };
