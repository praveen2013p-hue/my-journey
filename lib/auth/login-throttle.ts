/**
 * Brute-force guard for the sign-in form (security pass, Dec 2026).
 * Counts failed attempts per client IP and per username; after
 * MAX_FAILURES (IP) or MAX_FAILURES_PER_USERNAME inside WINDOW_MS the key
 * is locked for LOCK_MS. A correct
 * password clears the counters for that IP and username.
 *
 * Counted in memory per server instance, and (since the Dec 2026 audit)
 * also in the login_lockouts table through the *Shared functions below, so
 * a lockout holds across instances and cold starts. Without that table the
 * shared functions quietly fall back to memory only.
 */

import { deleteLockouts, readLockouts, writeLockout } from "../db/security-log";

export const MAX_FAILURES = 5;
/** Higher for a username than for an IP, so someone who guesses the
 * username can't easily keep the real owner locked out. */
export const MAX_FAILURES_PER_USERNAME = 15;
const WINDOW_MS = 15 * 60_000;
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

// ------------------------------------------------ shared (database) versions

function safe<T>(p: Promise<T>, fallback: T): Promise<T> {
  // A database hiccup must never block sign-in: memory still guards.
  return p.catch((err) => {
    console.error("[login-throttle] lockout table unavailable", err);
    return fallback;
  });
}

/** Like loginRetryAfterSeconds, but also honours locks written by other instances. */
export async function loginRetryAfterSecondsShared(ip: string, username: string, now = Date.now()): Promise<number> {
  const local = loginRetryAfterSeconds(ip, username, now);
  const rows = await safe(readLockouts(keysFor(ip, username)), null);
  let until = 0;
  for (const row of rows ?? []) {
    const t = row.locked_until ? Date.parse(row.locked_until) : 0;
    if (t > now) until = Math.max(until, t);
  }
  const shared = until > now ? Math.ceil((until - now) / 1000) : 0;
  return Math.max(local, shared);
}

export async function recordLoginFailureShared(ip: string, username: string, now = Date.now()): Promise<void> {
  recordLoginFailure(ip, username, now);
  const keys = keysFor(ip, username);
  const rows = await safe(readLockouts(keys), null);
  if (rows === null) return;
  await safe(
    Promise.all(
      keys.map((key) => {
        const row = rows.find((r) => r.key === key);
        const failures = (row?.failures ?? []).map((t) => Date.parse(t)).filter((t) => t > now - WINDOW_MS);
        failures.push(now);
        const limit = key.startsWith("user:") ? MAX_FAILURES_PER_USERNAME : MAX_FAILURES;
        const locked = failures.length >= limit;
        return writeLockout({
          key,
          failures: locked ? [] : failures.map((t) => new Date(t).toISOString()),
          locked_until: locked ? new Date(now + LOCK_MS).toISOString() : (row?.locked_until ?? null),
        });
      }),
    ),
    [],
  );
}

export async function clearLoginFailuresShared(ip: string, username: string): Promise<void> {
  clearLoginFailures(ip, username);
  await safe(deleteLockouts(keysFor(ip, username)), undefined);
}

export function __resetLoginThrottleForTests(): void {
  entries.clear();
}
