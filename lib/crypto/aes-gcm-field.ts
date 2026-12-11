/**
 * Generic AES-256-GCM encrypt/decrypt for a single text field at rest,
 * keyed off one environment variable. Shared by lib/auth/token-encryption.ts
 * (the Kite access token) and lib/vault/encryption.ts (Family Vault policy
 * numbers, account numbers, etc.) so both get the same reviewed crypto
 * instead of two copies.
 *
 * Uses the Web Crypto API (`crypto.subtle`), not Node's `crypto` module, so
 * this works in both edge and Node runtimes.
 */

function toBase64Url(bytes: Uint8Array | ArrayBuffer): string {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (const byte of buf) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export interface FieldCipher {
  /** Returns `iv.ciphertext`, both base64url, safe to store in a text column. */
  encrypt(plaintext: string): Promise<string>;
  /** Inverse of encrypt. Throws if the key changed or the value is corrupt. */
  decrypt(stored: string): Promise<string>;
}

/**
 * `envVarName` is read lazily (on first use, not at module load) so tests
 * can set it per-case, and `whatFor` only shapes the error message when
 * it's missing.
 */
export function createFieldCipher(envVarName: string, whatFor: string, context?: string): FieldCipher {
  async function getKey(): Promise<CryptoKey> {
    const secret = process.env[envVarName];
    if (!secret) {
      throw new Error(`${envVarName} must be set to store ${whatFor}.`);
    }
    // `context` derives a separate key from the same env var (e.g. the
    // two-step-login secret reuses VAULT_ENC_KEY without sharing the vault's
    // actual AES key). No context = the original key, so existing data
    // still decrypts.
    const material = context ? `${context}:${secret}` : secret;
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(material));
    return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
  }

  return {
    async encrypt(plaintext: string): Promise<string> {
      const key = await getKey();
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ciphertext = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv: iv as BufferSource },
        key,
        new TextEncoder().encode(plaintext),
      );
      return `${toBase64Url(iv)}.${toBase64Url(new Uint8Array(ciphertext))}`;
    },

    async decrypt(stored: string): Promise<string> {
      const dotIndex = stored.indexOf(".");
      if (dotIndex < 0) throw new Error(`Malformed encrypted ${whatFor}.`);
      const key = await getKey();
      const iv = fromBase64Url(stored.slice(0, dotIndex));
      const ciphertext = fromBase64Url(stored.slice(dotIndex + 1));
      const plaintext = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: iv as BufferSource },
        key,
        ciphertext as BufferSource,
      );
      return new TextDecoder().decode(plaintext);
    },
  };
}
