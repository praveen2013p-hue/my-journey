/**
 * Whole-file encryption for backups: gzip, then AES-256-GCM. Key derived
 * from VAULT_ENC_KEY with its own context (so no new secret to manage -
 * but keep a copy of VAULT_ENC_KEY in your password manager: without it
 * neither the vault nor the backups can be read).
 *
 * File layout: "MJB1" (4 bytes) | iv (12 bytes) | ciphertext+tag.
 */

import { gunzipSync, gzipSync } from "zlib";

const MAGIC = new TextEncoder().encode("MJB1");

async function backupKey(): Promise<CryptoKey> {
  const secret = process.env.VAULT_ENC_KEY;
  if (!secret) throw new Error("VAULT_ENC_KEY must be set to encrypt or read backups.");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`mj-backup-v1:${secret}`));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function encryptBackupBytes(plain: Uint8Array, gzip = true): Promise<Buffer> {
  const body = gzip ? gzipSync(plain) : plain;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, await backupKey(), body as BufferSource),
  );
  return Buffer.concat([MAGIC, iv, ct]);
}

export async function decryptBackupBytes(file: Uint8Array, gzip = true): Promise<Buffer> {
  if (file.length < 16 || Buffer.compare(Buffer.from(file.subarray(0, 4)), Buffer.from(MAGIC)) !== 0) {
    throw new Error("Not a My Journey backup file.");
  }
  const iv = file.subarray(4, 16);
  const plain = Buffer.from(
    await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv as BufferSource }, await backupKey(), file.subarray(16) as BufferSource),
  );
  return gzip ? gunzipSync(plain) : plain;
}
