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

describe("vault text + file encryption (Dec 2026)", () => {
  it("seals and opens text, passes old plain values through", async () => {
    const { sealText, openText, isSealed } = await import("./encryption");
    const sealed = await sealText("Spouse - 50%");
    expect(sealed).toMatch(/^enc:v1:/);
    expect(isSealed(sealed)).toBe(true);
    expect(await openText(sealed)).toBe("Spouse - 50%");
    expect(await openText("written before encryption")).toBe("written before encryption");
    expect(await sealText(sealed)).toBe(sealed); // never double-encrypts
    expect(await sealText(null)).toBeNull();
    expect(await sealText("")).toBe("");
  });

  it("encrypts files and refuses a tampered one", async () => {
    const { encryptVaultFile, decryptVaultFile } = await import("./encryption");
    const pdf = Buffer.from("%PDF-1.4 policy document");
    const enc = await encryptVaultFile(pdf);
    expect(enc.includes(Buffer.from("policy"))).toBe(false);
    expect((await decryptVaultFile(enc)).toString()).toBe(pdf.toString());
    enc[enc.length - 1] ^= 1;
    await expect(decryptVaultFile(enc)).rejects.toThrow();
  });

  it("stores vault notes, nominee and contact details encrypted, reads them back plain", async () => {
    const { __resetStoreForTests, readStore } = await import("../db/local-store");
    const { createVaultItem, listVaultItems, updateVaultItem } = await import("../db/vault-items");
    const { createVaultContact, listVaultContacts } = await import("../db/vault-contacts");
    await __resetStoreForTests();
    const item = await createVaultItem("u1", {
      category: "insurance",
      owner_label: "Self",
      title: "Term plan",
      institution: "Insurer",
      sub_kind: "life",
      identifier: "POL123",
      amount_primary: 1,
      amount_secondary: null,
      frequency: null,
      due_date: null,
      nominee: "Spouse",
      notes: "Agent: call before renewal",
    });
    expect(item.nominee).toBe("Spouse");
    await createVaultContact("u1", { name: "CA", role: "Tax", phone: "+91 98", email: "ca@example.test", notes: "n" });
    const raw = await readStore();
    expect(raw.vault_items[0].nominee).toMatch(/^enc:v1:/);
    expect(raw.vault_items[0].notes).toMatch(/^enc:v1:/);
    expect(raw.vault_contacts[0].phone).toMatch(/^enc:v1:/);
    expect(raw.vault_contacts[0].email).toMatch(/^enc:v1:/);
    expect(raw.vault_contacts[0].name).toBe("CA");
    expect((await listVaultItems())[0].notes).toBe("Agent: call before renewal");
    expect((await listVaultContacts())[0].phone).toBe("+91 98");
    const updated = await updateVaultItem(item.id, { notes: "changed" });
    expect(updated?.notes).toBe("changed");
    expect(updated?.nominee).toBe("Spouse");
  });
});
