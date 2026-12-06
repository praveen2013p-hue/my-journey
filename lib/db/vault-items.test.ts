import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createVaultItem,
  deleteVaultItem,
  listVaultItems,
  revealVaultItemIdentifier,
  updateVaultItem,
} from "./vault-items";
import { createVaultDocument, listVaultDocuments } from "./vault-documents";
import { __resetStoreForTests } from "./local-store";
import type { VaultItemInput } from "./vault-items";

const ORIGINAL_KEY = process.env.VAULT_ENC_KEY;

beforeEach(async () => {
  process.env.VAULT_ENC_KEY = "test-vault-encryption-key-at-least-32-chars";
  await __resetStoreForTests();
});

afterEach(() => {
  process.env.VAULT_ENC_KEY = ORIGINAL_KEY;
});

function itemInput(overrides: Partial<VaultItemInput> = {}): VaultItemInput {
  return {
    category: "insurance",
    owner_label: "Self",
    title: "LIC Jeevan Anand",
    institution: "LIC",
    sub_kind: "life",
    amount_primary: 500000,
    amount_secondary: 12000,
    frequency: "yearly",
    due_date: "2027-01-01",
    nominee: "Spouse",
    notes: null,
    ...overrides,
  };
}

describe("vault items", () => {
  it("creates an item recording who added it, but not scoping it to them", async () => {
    const item = await createVaultItem("user-praveen", itemInput());
    expect(item.created_by_user_id).toBe("user-praveen");
    expect(item.category).toBe("insurance");
  });

  it("is shared - every account sees every item regardless of who added it", async () => {
    await createVaultItem("user-praveen", itemInput({ title: "Praveen's policy" }));
    await createVaultItem("user-purnima", itemInput({ title: "Purnima's policy" }));
    const items = await listVaultItems();
    expect(items.map((i) => i.title).sort()).toEqual(["Praveen's policy", "Purnima's policy"]);
  });

  it("never stores the plaintext identifier, and decrypts it back only on reveal", async () => {
    const item = await createVaultItem("user-praveen", itemInput({ identifier: "LIC-POLICY-998877" }));
    expect(item.identifier_enc).not.toContain("998877");
    expect(await revealVaultItemIdentifier(item.id)).toBe("LIC-POLICY-998877");
  });

  it("leaves identifier_enc null when no identifier is given", async () => {
    const item = await createVaultItem("user-praveen", itemInput());
    expect(item.identifier_enc).toBeNull();
    expect(await revealVaultItemIdentifier(item.id)).toBeNull();
  });

  it("updates fields without disturbing the encrypted identifier", async () => {
    const item = await createVaultItem("user-praveen", itemInput({ identifier: "ACC-12345" }));
    const updated = await updateVaultItem(item.id, { notes: "Renewed for another year" });
    expect(updated?.notes).toBe("Renewed for another year");
    expect(await revealVaultItemIdentifier(item.id)).toBe("ACC-12345");
  });

  it("re-encrypts when a new identifier is explicitly passed to update", async () => {
    const item = await createVaultItem("user-praveen", itemInput({ identifier: "OLD-NUMBER" }));
    await updateVaultItem(item.id, { identifier: "NEW-NUMBER" });
    expect(await revealVaultItemIdentifier(item.id)).toBe("NEW-NUMBER");
  });

  it("deletes an item", async () => {
    const item = await createVaultItem("user-praveen", itemInput());
    await deleteVaultItem(item.id);
    expect(await listVaultItems()).toHaveLength(0);
  });

  it("deleting an item also deletes documents attached to it, never a document attached to another item", async () => {
    const item = await createVaultItem("user-praveen", itemInput());
    const otherItem = await createVaultItem("user-praveen", itemInput({ title: "Other policy" }));
    await createVaultDocument("user-praveen", {
      vault_item_id: item.id,
      title: "Policy PDF",
      storage_path: `${item.id}/policy.pdf`,
      file_name: "policy.pdf",
      file_size_bytes: 1024,
      content_type: "application/pdf",
    });
    await createVaultDocument("user-praveen", {
      vault_item_id: otherItem.id,
      title: "Other policy PDF",
      storage_path: `${otherItem.id}/policy.pdf`,
      file_name: "policy.pdf",
      file_size_bytes: 1024,
      content_type: "application/pdf",
    });

    await deleteVaultItem(item.id);

    expect(await listVaultDocuments(item.id)).toHaveLength(0);
    expect(await listVaultDocuments(otherItem.id)).toHaveLength(1);
  });
});
