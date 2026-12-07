import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";

describe("hashPassword / verifyPassword", () => {
  it("verifies the correct password against its own hash", async () => {
    const hash = await hashPassword("a-real-password");
    expect(await verifyPassword("a-real-password", hash)).toBe(true);
  });

  it("rejects a wrong password", async () => {
    const hash = await hashPassword("a-real-password");
    expect(await verifyPassword("wrong-password", hash)).toBe(false);
  });

  it("uses a different salt (and hash) each call for the same password", async () => {
    const hashA = await hashPassword("same-password");
    const hashB = await hashPassword("same-password");
    expect(hashA).not.toBe(hashB);
  });

  it("stores the hash in the self-describing scrypt:<salt>:<hash> format", async () => {
    const hash = await hashPassword("anything");
    expect(hash).toMatch(/^scrypt:[0-9a-f]+:[0-9a-f]+$/);
  });

  it("rejects a malformed stored hash instead of throwing", async () => {
    expect(await verifyPassword("anything", "not-a-real-hash")).toBe(false);
    expect(await verifyPassword("anything", "scrypt:onlytwoparts")).toBe(false);
    expect(await verifyPassword("anything", "bcrypt:abcd:abcd")).toBe(false);
  });
});
