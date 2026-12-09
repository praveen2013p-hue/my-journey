import { VaultOverviewCard } from "@/components/vault/VaultOverviewCard";
import { VaultTabs } from "@/components/vault/VaultTabs";
import { PageHeader } from "@/components/PageHeader";
import { verifySession } from "@/lib/auth/dal";
import { getVaultPageData } from "@/lib/vault-page-data";

function istToday(): string {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}

export default async function VaultPage() {
  await verifySession();
  const data = await getVaultPageData();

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
