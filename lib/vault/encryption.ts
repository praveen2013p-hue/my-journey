/**
 * Encrypts Family Vault's sensitive free-text fields at rest - policy
 * numbers, bank/loan account numbers (DECISIONS.md: "fully secured
 * personal website" for insurance/accounts/loans a family member would
 * need in an emergency). Separate key from TOKEN_ENC_KEY (Kite) so the
 * two can be rotated independently - this one protects real family
 * financial PII, not a revocable trading-API token.
 */

import { createFieldCipher } from "../crypto/aes-gcm-field";

const cipher = createFieldCipher("VAULT_ENC_KEY", "a Family Vault identifier (policy/account number)");

export const encryptVaultField = cipher.encrypt;
export const decryptVaultField = cipher.decrypt;

// ---------------------------------------------------------------------------
// Dec 2026 "10/10" pass: the vault's other private text (notes, nominee,
// contact phone/email/notes) and uploaded document files are encrypted too.
//
// Text is stored in the SAME column, prefixed "enc:v1:" - no schema change,
// and a value without the prefix (written before this change) still reads
// as plain text, so nothing breaks before old rows are converted
// (lib/vault/encrypt-existing.ts).

export const SEALED_PREFIX = "enc:v1:";

export function isSealed(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(SEALED_PREFIX);
}

/** Encrypts a text value for storage. null/empty stays as it is. Already-sealed values are left alone. */
export async function sealText(value: string | null | undefined): Promise<string | null> {
  if (value === null || value === undefined || value === "") return value ?? null;
  if (isSealed(value)) return value;
  return SEALED_PREFIX + (await cipher.encrypt(value));
}

/** Reads a stored value: decrypts "enc:v1:" values, passes old plain values through. */
export async function openText(value: string | null | undefined): Promise<string | null> {
  if (value === null || value === undefined) return null;
  if (!isSealed(value)) return value;
  return cipher.decrypt(value.slice(SEALED_PREFIX.length));
}

// Document files: AES-256-GCM over the whole file, key derived from
// VAULT_ENC_KEY with its own context. Layout: "MJV1" | iv(12) | ciphertext.

const FILE_MAGIC = Buffer.from("MJV1");

async function fileKey(): Promise<CryptoKey> {
  const secret = process.env.VAULT_ENC_KEY;
  if (!secret) throw new Error("VAULT_ENC_KEY must be set to store Family Vault documents.");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`mj-vault-doc-v1:${secret}`));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function encryptVaultFile(bytes: Uint8Array): Promise<Buffer> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, await fileKey(), bytes as BufferSource);
  return Buffer.concat([FILE_MAGIC, Buffer.from(iv), Buffer.from(ct)]);
}

export async function decryptVaultFile(file: Uint8Array): Promise<Buffer> {
  if (file.length < 16 || !Buffer.from(file.subarray(0, 4)).equals(FILE_MAGIC)) {
    throw new Error("Not an encrypted vault document.");
  }
  const pt = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: file.subarray(4, 16) as BufferSource },
    await fileKey(),
    file.subarray(16) as BufferSource,
  );
  return Buffer.from(pt);
}
