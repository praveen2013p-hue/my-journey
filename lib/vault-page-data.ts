/**
 * Server-side aggregation for the /vault page - mirrors
 * lib/personal-space-data.ts's role for Personal Space. Shared data
 * (lib/db/vault-items.ts etc.), so unlike most *-data.ts files here this
 * one takes no userId.
 */

import { listVaultContacts } from "./db/vault-contacts";
import { listAllVaultDocuments } from "./db/vault-documents";
import { listVaultItems } from "./db/vault-items";
import type { VaultContactRow, VaultDocumentRow, VaultItemRow } from "./db/schema-types";

export interface VaultPageData {
  items: VaultItemRow[];
  contacts: VaultContactRow[];
  /** Keyed by vault_item_id; a standalone document (vault_item_id null) is never in here. */
  documentsByItemId: Record<string, VaultDocumentRow[]>;
  standaloneDocuments: VaultDocumentRow[];
}

export async function getVaultPageData(): Promise<VaultPageData> {
  const [items, contacts, documents] = await Promise.all([
    listVaultItems(),
    listVaultContacts(),
    listAllVaultDocuments(),
  ]);

  const documentsByItemId: Record<string, VaultDocumentRow[]> = {};
  const standaloneDocuments: VaultDocumentRow[] = [];
  for (const doc of documents) {
    if (doc.vault_item_id) {
      (documentsByItemId[doc.vault_item_id] ??= []).push(doc);
    } else {
      standaloneDocuments.push(doc);
    }
  }

  return { items, contacts, documentsByItemId, standaloneDocuments };
}
