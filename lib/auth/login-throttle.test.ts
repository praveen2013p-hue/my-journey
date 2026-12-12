import { beforeEach, describe, expect, it } from "vitest";
import {
  __resetLoginThrottleForTests,
  clearLoginFailures,
  LOCK_MS,
  loginRetryAfterSeconds,
  MAX_FAILURES,
  MAX_FAILURES_PER_USERNAME,
  recordLoginFailure,
} from "./login-throttle";

beforeEach(() => __resetLoginThrottleForTests());

describe("login throttle", () => {
  it("allows attempts until the IP limit, then locks that IP", () => {
    const now = 1_000_000;
    for (let i = 0; i < MAX_FAILURES - 1; i++) recordLoginFailure("1.1.1.1", "a", now);
    expect(loginRetryAfterSeconds("1.1.1.1", "a", now)).toBe(0);
    recordLoginFailure("1.1.1.1", "a", now);
    expect(loginRetryAfterSeconds("1.1.1.1", "zzz", now)).toBe(LOCK_MS / 1000);
    expect(loginRetryAfterSeconds("2.2.2.2", "zzz", now)).toBe(0);
  });

  it("locks a username only after many failures from different IPs", () => {
    const now = 1_000_000;
    for (let i = 0; i < MAX_FAILURES_PER_USERNAME - 1; i++) recordLoginFailure(`10.0.0.${i}`, "owner", now);
    expect(loginRetryAfterSeconds("9.9.9.9", "owner", now)).toBe(0);
    recordLoginFailure("10.0.1.1", "owner", now);
    expect(loginRetryAfterSeconds("9.9.9.9", "Owner", now)).toBeGreaterThan(0);
  });

  it("unlocks after the lock time and forgets old failures", () => {
    const now = 1_000_000;
    for (let i = 0; i < MAX_FAILURES; i++) recordLoginFailure("1.1.1.1", "a", now);
    expect(loginRetryAfterSeconds("1.1.1.1", "a", now + LOCK_MS + 1)).toBe(0);
  });

  it("a successful sign-in clears the counters", () => {
    const now = 1_000_000;
    for (let i = 0; i < MAX_FAILURES - 1; i++) recordLoginFailure("1.1.1.1", "a", now);
    clearLoginFailures("1.1.1.1", "a");
    recordLoginFailure("1.1.1.1", "a", now);
    expect(loginRetryAfterSeconds("1.1.1.1", "a", now)).toBe(0);
  });
});

describe("shared lockout without the database table", () => {
  it("still locks from memory", async () => {
    const { __resetLoginThrottleForTests, loginRetryAfterSecondsShared, recordLoginFailureShared, MAX_FAILURES } = await import("./login-throttle");
    __resetLoginThrottleForTests();
    for (let i = 0; i < MAX_FAILURES; i++) await recordLoginFailureShared("9.9.9.9", "someone");
    expect(await loginRetryAfterSecondsShared("9.9.9.9", "someone")).toBeGreaterThan(0);
  });
});
