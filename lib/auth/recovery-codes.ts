/**
 * One-time recovery codes for two-step login - the way back in if the
 * phone with the authenticator app is lost. Ten codes, each usable once.
 * Only SHA-256 hashes are stored: each code carries 50 random bits, so a
 * plain hash (no slow KDF) is enough, and the plaintext is shown exactly
 * once, when the codes are created.
 */

// Crockford-style alphabet: no 0/O or 1/I/L to mix up when typing from paper.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

export const RECOVERY_CODE_COUNT = 10;

function randomChars(n: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(n * 2));
  let out = "";
  for (let i = 0; out.length < n && i < bytes.length; i++) {
    // Rejection sampling keeps every character equally likely.
    const limit = 256 - (256 % ALPHABET.length);
    if (bytes[i] < limit) out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out.length === n ? out : randomChars(n);
}

/** e.g. "K7Q2-M9XD-4H" */
export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  return Array.from({ length: count }, () => {
    const raw = randomChars(10);
    return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`;
  });
}

/** Case, spaces and dashes don't matter when typing a code back. */
export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^0-9A-Z]/g, "");
}

export function looksLikeRecoveryCode(code: string): boolean {
  return normalizeRecoveryCode(code).length === 10 && /[A-Z]/i.test(code);
}

export async function hashRecoveryCode(code: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`mj-recovery:${normalizeRecoveryCode(code)}`),
  );
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
