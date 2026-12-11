/**
 * Brute-force guard for the sign-in form (security pass, Dec 2026).
 * Counts failed attempts per client IP and per username; after
 * MAX_FAILURES (IP) or MAX_FAILURES_PER_USERNAME inside WINDOW_MS the key
 * is locked for LOCK_MS. A correct
 * password clears the counters for that IP and username.
 *
 * In memory, per server instance - like the webhook's wrong-secret limiter
 * (lib/webhook/security.ts). Vercel reuses warm instances, so this blunts
 * password guessing a lot without needing a new database table. The
 * scrypt hash already makes each guess slow.
 */

export const MAX_FAILURES = 5;
/** Higher for a username than for an IP, so someone who guesses the
 * username can't easily keep the real owner locked out. */
export const MAX_FAILURES_PER_USERNAME = 15;
export const WINDOW_MS = 15 * 60_000;
export const LOCK_MS = 15 * 60_000;

interface Entry {
  failures: number[];
  lockedUntil: number;
}

const entries = new Map<string, Entry>();

function keysFor(ip: string, username: string): string[] {
  const keys = [`ip:${ip}`];
  const user = username.trim().toLowerCase();
  if (user) keys.push(`user:${user}`);
  return keys;
}

/** Seconds until the caller may try again, or 0 when not locked. */
export function loginRetryAfterSeconds(ip: string, username: string, now = Date.now()): number {
  let until = 0;
  for (const key of keysFor(ip, username)) {
    const entry = entries.get(key);
    if (entry && entry.lockedUntil > now) until = Math.max(until, entry.lockedUntil);
  }
  return until > now ? Math.ceil((until - now) / 1000) : 0;
}

export function recordLoginFailure(ip: string, username: string, now = Date.now()): void {
  for (const key of keysFor(ip, username)) {
    const entry = entries.get(key) ?? { failures: [], lockedUntil: 0 };
    entry.failures = entry.failures.filter((t) => t > now - WINDOW_MS);
    entry.failures.push(now);
    const limit = key.startsWith("user:") ? MAX_FAILURES_PER_USERNAME : MAX_FAILURES;
    if (entry.failures.length >= limit) {
      entry.lockedUntil = now + LOCK_MS;
      entry.failures = [];
    }
    entries.set(key, entry);
  }
  // Keep the map small: drop stale entries now and then.
  if (entries.size > 500) {
    for (const [key, entry] of entries) {
      if (entry.lockedUntil < now && entry.failures.every((t) => t <= now - WINDOW_MS)) entries.delete(key);
    }
  }
}

export function clearLoginFailures(ip: string, username: string): void {
  for (const key of keysFor(ip, username)) entries.delete(key);
}

export function __resetLoginThrottleForTests(): void {
  entries.clear();
}
