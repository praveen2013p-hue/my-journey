import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { decryptVaultField, encryptVaultField } from "./encryption";

const ORIGINAL_KEY = process.env.VAULT_ENC_KEY;

beforeEach(() => {
  process.env.VAULT_ENC_KEY = "test-vault-encryption-key-at-least-32-chars";
});

afterEach(() => {
  process.env.VAULT_ENC_KEY = ORIGINAL_KEY;
});

describe("encryptVaultField / decryptVaultField", () => {
  it("round-trips a policy/account number", async () => {
    const encrypted = await encryptVaultField("LIC-123456789");
    expect(encrypted).not.toContain("LIC-123456789");
    expect(await decryptVaultField(encrypted)).toBe("LIC-123456789");
  });

  it("fails to decrypt with the wrong key", async () => {
    const encrypted = await encryptVaultField("some-account-number");
    process.env.VAULT_ENC_KEY = "a-totally-different-encryption-key-value";
    await expect(decryptVaultField(encrypted)).rejects.toThrow();
  });

  it("throws instead of silently returning garbage when VAULT_ENC_KEY is unset", async () => {
    delete process.env.VAULT_ENC_KEY;
    await expect(encryptVaultField("anything")).rejects.toThrow();
  });
});
