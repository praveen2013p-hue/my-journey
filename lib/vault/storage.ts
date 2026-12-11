/**
 * Where a Family Vault document's bytes actually live. Supabase Storage
 * (private bucket, signed URLs - never a public link) when configured,
 * same as every other Supabase-vs-local-store split in this app
 * (DECISIONS.md); a local temp-dir fallback otherwise, so `next dev`
 * without Supabase still works end to end.
 *
 * Downloads never hand out the storage path or a long-lived URL directly -
 * every read goes through app/api/vault/documents/[id]/download, which
 * checks the session first and only then mints a short-lived signed URL
 * (Supabase) or streams the file itself (local dev).
 */

import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { getSupabaseServiceClient, isSupabaseConfigured } from "../db/config";

const BUCKET = "vault-documents";
const SIGNED_URL_TTL_SECONDS = 60;
const LOCAL_DIR = path.join(os.tmpdir(), "my-journey-dev-vault-files");

let bucketEnsured = false;

async function ensureBucket(): Promise<void> {
  if (bucketEnsured) return;
  const supabase = getSupabaseServiceClient();
  const { error } = await supabase.storage.createBucket(BUCKET, { public: false });
  // "already exists" on every call after the first - fine, that's the point.
  if (error && !/already exists/i.test(error.message)) throw error;
  bucketEnsured = true;
}

/** `storagePath` is namespaced by a fresh uuid so re-uploading the same filename never collides. */
export function buildStoragePath(id: string, fileName: string): string {
  return `${id}/${fileName}`;
}

export async function uploadVaultDocument(
  storagePath: string,
  bytes: Buffer,
  contentType: string,
): Promise<void> {
  if (isSupabaseConfigured()) {
    await ensureBucket();
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase.storage.from(BUCKET).upload(storagePath, bytes, {
      contentType,
      upsert: false,
    });
    if (error) throw error;
    return;
  }

  const fullPath = path.join(LOCAL_DIR, storagePath);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, bytes);
}

/** A same-origin way to fetch the bytes - a signed URL to redirect to (Supabase), or this process reading the local file itself. */
export type VaultDocumentSource = { kind: "redirect"; url: string } | { kind: "bytes"; data: Buffer };

export async function readVaultDocument(storagePath: string): Promise<VaultDocumentSource> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);
    if (error) throw error;
    return { kind: "redirect", url: data.signedUrl };
  }

  const data = await fs.readFile(path.join(LOCAL_DIR, storagePath));
  return { kind: "bytes", data };
}

export async function deleteVaultDocument(storagePath: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase.storage.from(BUCKET).remove([storagePath]);
    if (error) throw error;
    return;
  }

  await fs.rm(path.join(LOCAL_DIR, storagePath), { force: true });
}

/** The raw bytes of a stored document (backups, re-encryption) - never sent to a browser from here. */
export async function downloadVaultDocumentBytes(storagePath: string): Promise<Buffer> {
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase.storage.from(BUCKET).download(storagePath);
    if (error) throw error;
    return Buffer.from(await data.arrayBuffer());
  }
  return fs.readFile(path.join(LOCAL_DIR, storagePath));
}
