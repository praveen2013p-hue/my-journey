import { beforeEach, describe, expect, it } from "vitest";
import { createSessionCookieValue, createVaultUnlockCookieValue, verifyVaultUnlockCookieValue } from "./session";

beforeEach(() => {
  process.env.MOCK_AUTH_SECRET = "test-mock-auth-secret";
});

describe("vault unlock cookie", () => {
  it("is valid for the same person and sign-in", async () => {
    const c = await createVaultUnlockCookieValue("a@example.com", "sid-1");
    expect(await verifyVaultUnlockCookieValue(c, { email: "A@example.com", sid: "sid-1" })).toBe(true);
  });
  it("is refused for another sign-in or another person", async () => {
    const c = await createVaultUnlockCookieValue("a@example.com", "sid-1");
    expect(await verifyVaultUnlockCookieValue(c, { email: "a@example.com", sid: "sid-2" })).toBe(false);
    expect(await verifyVaultUnlockCookieValue(c, { email: "b@example.com", sid: "sid-1" })).toBe(false);
  });
  it("expires after 10 minutes", async () => {
    const c = await createVaultUnlockCookieValue("a@example.com", "sid-1");
    expect(await verifyVaultUnlockCookieValue(c, { email: "a@example.com", sid: "sid-1" }, Date.now() + 11 * 60_000)).toBe(false);
  });
  it("can't be swapped for a normal session cookie", async () => {
    const c = await createSessionCookieValue("a@example.com", undefined, "sid-1");
    expect(await verifyVaultUnlockCookieValue(c, { email: "a@example.com", sid: "sid-1" })).toBe(false);
  });
  it("rejects a tampered cookie", async () => {
    const c = await createVaultUnlockCookieValue("a@example.com", "sid-1");
    expect(await verifyVaultUnlockCookieValue(c.slice(0, -2) + "xx", { email: "a@example.com", sid: "sid-1" })).toBe(false);
  });
});
