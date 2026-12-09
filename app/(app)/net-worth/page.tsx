import { PageHeader } from "@/components/PageHeader";
import { NetWorthDashboard } from "@/components/net-worth/NetWorthDashboard";
import { verifySession } from "@/lib/auth/dal";
import { getNetWorthView } from "@/lib/net-worth-data";

/**
 * Read-only consolidated view across every Mutual Fund profile (every
 * family member) + NPS (DECISIONS.md) - pure aggregation of data these
 * trackers already have, no new entry forms, no new tables.
 */
export default async function NetWorthPage() {
  const session = await verifySession();
  const view = await getNetWorthView(session.userId);

  return (
    <>
      <PageHeader title="Net Worth" subtitle="Every Mutual Fund profile + NPS, combined" />
      <NetWorthDashboard view={view} />
    </>
  );
}
