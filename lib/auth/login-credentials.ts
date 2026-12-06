/**
 * Username + password sign-in (replaces the Phase 1 "pick your email, type
 * the shared access code" flow - DECISIONS.md). Configured as
 * `LOGIN_USERS="username:password,username2:password2"`, one pair per
 * account, index-matched to `ALLOWED_EMAILS`: the Nth pair signs in as the
 * Nth allow-listed email. The real per-user identity is still that email -
 * every per-user table, RLS row and Supabase `auth.users` entry is keyed by
 * it (`lib/auth/supabase-user-id.ts` needs a real email, not a username) -
 * this only changes what someone types to prove which account they are.
 *
 * Password comparison hashes both sides first (Web Crypto, same technique
 * the old access-code check used) so a wrong guess can't be timed into
 * learning how many characters matched.
 */

import { getAllowedEmails } from "./allowed-emails";

interface LoginUser {
  username: string;
  password: string;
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
      const password = separatorIndex === -1 ? "" : pair.slice(separatorIndex + 1);
      return { username: username.trim(), password, email: emails[i] ?? "" };
    })
    .filter((u): u is LoginUser => Boolean(u.username && u.password && u.email));
}

/** False means the login page should warn that no credentials are set yet - signing in is impossible until this is configured. */
export function isLoginConfigured(): boolean {
  return parseLoginUsers().length > 0;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Returns the matching account's real email on success - the per-user
 * identity everything else keys on - or null. Username match is
 * case-insensitive; password match is exact.
 */
export async function verifyLoginCredentials(username: string, password: string): Promise<string | null> {
  const normalized = username.trim().toLowerCase();
  const user = parseLoginUsers().find((u) => u.username.toLowerCase() === normalized);
  if (!user) return null;

  const [candidateHash, configuredHash] = await Promise.all([sha256Hex(password), sha256Hex(user.password)]);
  return candidateHash === configuredHash ? user.email : null;
}
