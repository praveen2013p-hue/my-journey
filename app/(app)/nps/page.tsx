import { AddEntryModal } from "@/components/nps/AddEntryModal";
import { NpsDashboard } from "@/components/nps/NpsDashboard";
import { YearGroupsView } from "@/components/nps/YearGroupsView";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { verifySession } from "@/lib/auth/dal";
import { listNpsEntries } from "@/lib/db/nps";
import { buildNpsView } from "@/lib/nps-stats";
import { contributionMix, monthlyReturns, returnsByYear } from "@/lib/wealth-insights";
import { ContributionMix } from "@/components/wealth/ContributionMix";
import { ReturnsHeatmap } from "@/components/wealth/ReturnsHeatmap";

export default async function NpsPage() {
  const session = await verifySession();
  const entries = await listNpsEntries(session.userId);
  const { dashboard, byYear, rows } = buildNpsView(entries);

  return (
    <>
      <PageHeader
        title="NPS"
        subtitle="Your NPS portfolio, tracked month by month"
        actions={<AddEntryModal />}
      />

      <NpsDashboard dashboard={dashboard} rows={rows} />

      {entries.length > 1 && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <ReturnsHeatmap years={returnsByYear(monthlyReturns(entries))} />
          <ContributionMix mix={contributionMix(entries)} gain={dashboard.gainAbs} />
        </div>
      )}

      {byYear.length === 0 ? (
        <EmptyState>No entries yet. Click &ldquo;+ Add entry&rdquo; to log your first month.</EmptyState>
      ) : (
        <YearGroupsView groups={byYear} />
      )}
    </>
  );
}
