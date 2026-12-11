/**
 * Username + password sign-in (replaces the Phase 1 "pick your email, type
 * the shared access code" flow - DECISIONS.md). Configured as
 * `LOGIN_USERS="username:scrypt-hash,username2:scrypt-hash2"`, one pair per
 * account, index-matched to `ALLOWED_EMAILS`: the Nth pair signs in as the
 * Nth allow-listed email. The real per-user identity is still that email -
 * every per-user table, RLS row and Supabase `auth.users` entry is keyed by
 * it (`lib/auth/supabase-user-id.ts` needs a real email, not a username) -
 * this only changes what someone types to prove which account they are.
 *
 * **Security fix (DECISIONS.md)**: `LOGIN_USERS` originally stored the
 * actual plaintext password (hashing only happened transiently at
 * verify-time, for timing-safety, never at rest) - anyone who could read
 * the env var (Vercel dashboard access, a `process.env` dump, a backup)
 * would see the real password. Each entry's second field is now a
 * `scrypt:<salt>:<hash>` blob produced by `hashPassword()`
 * (`lib/auth/password.ts`) - the plaintext password is never stored
 * anywhere, only ever compared against with a timing-safe `verifyPassword`.
 * This is a breaking format change on purpose: a plaintext fallback would
 * just keep the vulnerability alive as an option.
 */

import { getAllowedEmails } from "./allowed-emails";
import { verifyPassword } from "./password";
import { getPasswordOverride } from "../db/auth-security";

interface LoginUser {
  username: string;
  passwordHash: string;
  email: string;
}

function parseLoginUsers(): LoginUser[] {
  const raw = process.env.LOGIN_USERS ?? "";
  const emails = getAllowedEmails();
  return raw
    .split(",")
    .map((pair) => pair.trim())
    .filter(Boolean)
    .map((pair, i) => {
      const separatorIndex = pair.indexOf(":");
      const username = separatorIndex === -1 ? pair : pair.slice(0, separatorIndex);
      const passwordHash = separatorIndex === -1 ? "" : pair.slice(separatorIndex + 1);
      return { username: username.trim(), passwordHash, email: emails[i] ?? "" };
    })
    .filter((u): u is LoginUser => Boolean(u.username && u.passwordHash && u.email));
}

/** False means the login page should warn that no credentials are set yet - signing in is impossible until this is configured. */
export function isLoginConfigured(): boolean {
  return parseLoginUsers().length > 0;
}

/**
 * Returns the matching account's real email on success - the per-user
 * identity everything else keys on - or null. Username match is
 * case-insensitive. An unknown username still runs a dummy `verifyPassword`
 * call before returning, so response timing doesn't reveal which usernames
 * are configured.
 */
export async function verifyLoginCredentials(username: string, password: string): Promise<string | null> {
  const normalized = username.trim().toLowerCase();
  const user = parseLoginUsers().find((u) => u.username.toLowerCase() === normalized);
  if (!user) {
    await verifyPassword(password, "scrypt:00000000000000000000000000000000:00");
    return null;
  }

  // A password changed in Settings (auth_passwords) replaces the LOGIN_USERS
  // one; deleting that row brings the original back.
  const override = await getPasswordOverride(user.email);
  const ok = await verifyPassword(password, override ?? user.passwordHash);
  return ok ? user.email : null;
}

/**
 * A friendly first name for greetings ("Good morning, Praveen"): the
 * account's sign-in username (letters only, capitalised), else the email's
 * name part. Display only - never used to identify anyone.
 */
export function greetingNameForEmail(email: string): string | null {
  const user = parseLoginUsers().find((u) => u.email.toLowerCase() === email.toLowerCase());
  const raw = (user?.username ?? email.split("@")[0] ?? "").split(/[._\-\s]/)[0].replace(/[^a-zA-Z]/g, "");
  if (raw.length < 2) return null;
  return raw[0].toUpperCase() + raw.slice(1).toLowerCase();
}

/** Checks a password for an already-known email (used by Change password). */
export async function verifyPasswordForEmail(email: string, password: string): Promise<boolean> {
  const user = parseLoginUsers().find((u) => u.email.toLowerCase() === email.toLowerCase());
  if (!user) return false;
  const override = await getPasswordOverride(user.email);
  return verifyPassword(password, override ?? user.passwordHash);
}
