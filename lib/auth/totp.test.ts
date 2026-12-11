import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, generateTotpSecret, otpauthUri, totpCodeForStep, totpStep, verifyTotp } from "./totp";
import { generateRecoveryCodes, hashRecoveryCode, looksLikeRecoveryCode, normalizeRecoveryCode } from "./recovery-codes";

// RFC 6238 Appendix B: SHA-1 seed is the ASCII "12345678901234567890".
const RFC_SECRET = base32Encode(new TextEncoder().encode("12345678901234567890"));

describe("totp", () => {
  it("matches the RFC 6238 SHA-1 test vectors", async () => {
    const vectors: Array<[number, string]> = [
      [59, "94287082"],
      [1111111109, "07081804"],
      [1111111111, "14050471"],
      [1234567890, "89005924"],
      [2000000000, "69279037"],
      [20000000000, "65353130"],
    ];
    for (const [seconds, expected] of vectors) {
      expect(await totpCodeForStep(RFC_SECRET, totpStep(seconds * 1000), 8)).toBe(expected);
    }
  });

  it("round-trips base32", () => {
    const bytes = crypto.getRandomValues(new Uint8Array(20));
    expect(Array.from(base32Decode(base32Encode(bytes)))).toEqual(Array.from(bytes));
    expect(generateTotpSecret()).toMatch(/^[A-Z2-7]{32}$/);
  });

  it("accepts the current code and one step either side, nothing further", async () => {
    const secret = generateTotpSecret();
    const now = 1_700_000_000_000;
    const step = totpStep(now);
    expect(await verifyTotp(secret, await totpCodeForStep(secret, step), { nowMs: now })).toBe(step);
    expect(await verifyTotp(secret, await totpCodeForStep(secret, step - 1), { nowMs: now })).toBe(step - 1);
    expect(await verifyTotp(secret, await totpCodeForStep(secret, step + 1), { nowMs: now })).toBe(step + 1);
    expect(await verifyTotp(secret, await totpCodeForStep(secret, step - 3), { nowMs: now })).toBeNull();
    expect(await verifyTotp(secret, "12345", { nowMs: now })).toBeNull();
    expect(await verifyTotp(secret, "abcdef", { nowMs: now })).toBeNull();
  });

  it("refuses a code that was already used (replay)", async () => {
    const secret = generateTotpSecret();
    const now = 1_700_000_000_000;
    const step = totpStep(now);
    const code = await totpCodeForStep(secret, step);
    expect(await verifyTotp(secret, code, { nowMs: now, lastUsedStep: step })).toBeNull();
    expect(await verifyTotp(secret, code, { nowMs: now, lastUsedStep: step - 1 })).toBe(step);
  });

  it("builds an otpauth link authenticator apps understand", () => {
    const uri = otpauthUri("ABCDEF", "praveen");
    expect(uri.startsWith("otpauth://totp/My%20Journey%3Apraveen?")).toBe(true);
    expect(uri).toContain("secret=ABCDEF");
    expect(uri).toContain("issuer=My+Journey");
  });
});

describe("recovery codes", () => {
  it("makes ten distinct, readable codes", () => {
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const c of codes) {
      expect(c).toMatch(/^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{2}$/);
    }
  });

  it("hashes ignoring case, spaces and dashes", async () => {
    expect(await hashRecoveryCode("k7q2-m9xd-4h")).toBe(await hashRecoveryCode("K7Q2 M9XD 4H"));
    expect(await hashRecoveryCode("K7Q2-M9XD-4H")).not.toBe(await hashRecoveryCode("K7Q2-M9XD-4J"));
    expect(normalizeRecoveryCode("ab-cd")).toBe("ABCD");
  });

  it("tells a recovery code from a 6-digit code", () => {
    expect(looksLikeRecoveryCode("K7Q2-M9XD-4H")).toBe(true);
    expect(looksLikeRecoveryCode("123456")).toBe(false);
  });
});
