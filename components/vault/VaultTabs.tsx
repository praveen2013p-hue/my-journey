"use client";

import { useEffect, useMemo, useState } from "react";
import type { VaultContactRow, VaultDocumentRow, VaultItemCategory, VaultItemRow } from "@/lib/db/schema-types";
import { VAULT_CATEGORY_META } from "./category-meta";
import { VaultContactsAndDocsView } from "./VaultContactsAndDocsView";
import { VaultItemsView } from "./VaultItemsView";

type VaultTab = VaultItemCategory | "documents_contacts";

const CATEGORY_TABS: VaultItemCategory[] = ["insurance", "bank_account", "loan"];
const TAB_STORAGE_KEY = "mj.vault.tab";

export function VaultTabs({
  items,
  contacts,
  documentsByItemId,
  standaloneDocuments,
}: {
  items: VaultItemRow[];
  contacts: VaultContactRow[];
  documentsByItemId: Record<string, VaultDocumentRow[]>;
  standaloneDocuments: VaultDocumentRow[];
}) {
  const [tab, setTab] = useState<VaultTab>("insurance");

  useEffect(() => {
    // One-time sync from localStorage (a client-only external system) on
    // mount - can't be a lazy useState initializer without a server/client
    // hydration mismatch, since `window` doesn't exist during SSR.
    try {
      const stored = window.localStorage.getItem(TAB_STORAGE_KEY);
      if (stored && ((CATEGORY_TABS as string[]).includes(stored) || stored === "documents_contacts")) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setTab(stored as VaultTab);
      }
    } catch {
      // localStorage unavailable (private window etc.) - default to "insurance".
    }
  }, []);

  const itemsByCategory = useMemo(() => {
    const grouped: Record<VaultItemCategory, VaultItemRow[]> = { insurance: [], bank_account: [], loan: [] };
    for (const item of items) grouped[item.category].push(item);
    return grouped;
  }, [items]);

  function choose(next: VaultTab) {
    setTab(next);
    try {
      window.localStorage.setItem(TAB_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2 border-b border-border pb-4">
        {CATEGORY_TABS.map((key) => (
          <span
            key={key}
            role="button"
            tabIndex={0}
            onClick={() => choose(key)}
            onKeyDown={(e) => e.key === "Enter" && choose(key)}
            className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors duration-150 ${
              tab === key
                ? "border-gold-border bg-gold-wash-strong text-gold-light"
                : "border-border-strong text-muted hover:text-text"
            }`}
          >
            {VAULT_CATEGORY_META[key].label}
          </span>
        ))}
        <span
          role="button"
          tabIndex={0}
          onClick={() => choose("documents_contacts")}
          onKeyDown={(e) => e.key === "Enter" && choose("documents_contacts")}
          className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors duration-150 ${
            tab === "documents_contacts"
              ? "border-gold-border bg-gold-wash-strong text-gold-light"
              : "border-border-strong text-muted hover:text-text"
          }`}
        >
          Documents & Contacts
        </span>
      </div>

      {tab !== "documents_contacts" && (
        <VaultItemsView category={tab} items={itemsByCategory[tab]} documentsByItemId={documentsByItemId} />
      )}

      {tab === "documents_contacts" && (
        <VaultContactsAndDocsView contacts={contacts} standaloneDocuments={standaloneDocuments} />
      )}
    </div>
  );
}
