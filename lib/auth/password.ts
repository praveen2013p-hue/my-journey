/**
 * Password hashing for username/password sign-in (DECISIONS.md). Uses
 * Node's built-in `scrypt` (no new dependency) with a random salt per
 * password and a timing-safe comparison on verify - this only needs to
 * run in the login route itself (Node runtime), never in `proxy.ts`
 * (edge runtime), so it's fine to use Node's `crypto` module directly
 * rather than the Web Crypto API `lib/auth/session.ts` uses.
 */

import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "crypto";
import { promisify } from "util";

const scrypt = promisify(scryptCallback);

const KEY_LENGTH = 64;

/** Stored format: "scrypt:<saltHex>:<hashHex>" - self-describing so the scheme can change later without breaking old hashes. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derivedKey = (await scrypt(password, salt, KEY_LENGTH)) as Buffer;
  return `scrypt:${salt.toString("hex")}:${derivedKey.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, saltHex, hashHex] = parts;

  try {
    const salt = Buffer.from(saltHex, "hex");
    const expected = Buffer.from(hashHex, "hex");
    const derivedKey = (await scrypt(password, salt, expected.length)) as Buffer;
    return derivedKey.length === expected.length && timingSafeEqual(derivedKey, expected);
  } catch {
    return false;
  }
}
