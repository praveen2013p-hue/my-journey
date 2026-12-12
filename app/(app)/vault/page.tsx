import { VaultOverviewCard } from "@/components/vault/VaultOverviewCard";
import { VaultTabs } from "@/components/vault/VaultTabs";
import { PageHeader } from "@/components/PageHeader";
import { loadForSession } from "@/lib/auth/dal";
import { getVaultPageData } from "@/lib/vault-page-data";

function istToday(): string {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}

export default async function VaultPage() {
  // Vault reads start alongside the session check (nothing renders until it passes).
  const [, data] = await loadForSession(() => getVaultPageData());

  return (
    <>
      <PageHeader
        title="Family Vault"
        subtitle="Insurance, accounts, loans and documents - everything your family would need to find, in one place."
      />

      <VaultOverviewCard items={data.items} todayIso={istToday()} />

      <VaultTabs
        items={data.items}
        contacts={data.contacts}
        documentsByItemId={data.documentsByItemId}
        standaloneDocuments={data.standaloneDocuments}
      />
    </>
  );
}
