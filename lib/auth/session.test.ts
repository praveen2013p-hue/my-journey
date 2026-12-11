import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSessionCookieValue, SESSION_COOKIE_MAX_AGE, verifySessionCookieValue } from "./session";

afterEach(() => vi.useRealTimers());

beforeEach(() => {
  process.env.MOCK_AUTH_SECRET = "test-mock-auth-secret";
});

describe("mock session cookie", () => {
  it("round-trips a valid cookie back to its email", async () => {
    const cookie = await createSessionCookieValue("praveen@example.com");
    const payload = await verifySessionCookieValue(cookie);
    expect(payload?.email).toBe("praveen@example.com");
  });

  it("round-trips an optional userId alongside the email", async () => {
    const cookie = await createSessionCookieValue("praveen@example.com", "user-abc-123");
    const payload = await verifySessionCookieValue(cookie);
    expect(payload?.userId).toBe("user-abc-123");
  });

  it("leaves userId undefined when none is given (pre-existing cookie shape)", async () => {
    const cookie = await createSessionCookieValue("praveen@example.com");
    const payload = await verifySessionCookieValue(cookie);
    expect(payload?.userId).toBeUndefined();
  });

  it("rejects a tampered payload even with the original signature", async () => {
    const cookie = await createSessionCookieValue("praveen@example.com");
    const [payloadB64, signatureB64] = cookie.split(".");
    const tampered = `${payloadB64}x.${signatureB64}`;
    expect(await verifySessionCookieValue(tampered)).toBeNull();
  });

  it("rejects a validly signed cookie once it is older than the cookie lifetime", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const cookie = await createSessionCookieValue("praveen@example.com");
    vi.setSystemTime(Date.now() + (SESSION_COOKIE_MAX_AGE - 60) * 1000);
    expect(await verifySessionCookieValue(cookie)).not.toBeNull();
    vi.setSystemTime(Date.now() + 120 * 1000);
    expect(await verifySessionCookieValue(cookie)).toBeNull();
  });

  it("rejects a cookie signed with a different secret", async () => {
    const cookie = await createSessionCookieValue("praveen@example.com");
    process.env.MOCK_AUTH_SECRET = "a-different-secret";
    expect(await verifySessionCookieValue(cookie)).toBeNull();
  });

  it("rejects missing or malformed values without throwing", async () => {
    expect(await verifySessionCookieValue(undefined)).toBeNull();
    expect(await verifySessionCookieValue("")).toBeNull();
    expect(await verifySessionCookieValue("no-dot-in-here")).toBeNull();
    expect(await verifySessionCookieValue("garbage.garbage")).toBeNull();
  });
});

describe("two-step half-way cookie", () => {
  it("is never accepted as a session, and a session is never accepted as it", async () => {
    const { createMfaPendingCookieValue, verifyMfaPendingCookieValue, createSessionCookieValue, verifySessionCookieValue } =
      await import("./session");
    const pending = await createMfaPendingCookieValue("a@example.com");
    expect(await verifySessionCookieValue(pending)).toBeNull();
    expect((await verifyMfaPendingCookieValue(pending))?.email).toBe("a@example.com");
    const session = await createSessionCookieValue("a@example.com", undefined, "sid-1");
    expect(await verifyMfaPendingCookieValue(session)).toBeNull();
    expect((await verifySessionCookieValue(session))?.sid).toBe("sid-1");
  });
});
