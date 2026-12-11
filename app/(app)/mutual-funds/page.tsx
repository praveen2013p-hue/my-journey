import { AddEntryModal } from "@/components/mutual-funds/AddEntryModal";
import { ExportCsvButton } from "@/components/mutual-funds/ExportCsvButton";
import { ImportCsvModal } from "@/components/mutual-funds/ImportCsvModal";
import { MutualFundDashboard } from "@/components/mutual-funds/MutualFundDashboard";
import { ProfileTabs } from "@/components/mutual-funds/ProfileTabs";
import { YearGroupsView } from "@/components/mutual-funds/YearGroupsView";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { loadForSession } from "@/lib/auth/dal";
import { createMutualFundProfile, getMutualFundProfileById, listMutualFundProfiles } from "@/lib/db/mutual-fund-profiles";
import { listMutualFundEntries } from "@/lib/db/mutual-funds";
import { buildMutualFundView } from "@/lib/mutual-fund-stats";
import { contributionMix, currentMonthlySip, monthlyReturns, returnsByYear } from "@/lib/wealth-insights";
import { ContributionMix } from "@/components/wealth/ContributionMix";
import { GoalTracker } from "@/components/wealth/GoalTracker";
import { ReturnsHeatmap } from "@/components/wealth/ReturnsHeatmap";

export default async function MutualFundsPage({
  searchParams,
}: {
  searchParams: Promise<{ profile?: string }>;
}) {
  const { profile: profileIdParam } = await searchParams;

  const [, { activeProfile, entries, allProfiles }] = await loadForSession(async (me) => {
    // No ?profile= yet (first visit, or a bookmark from before profiles
    // existed) - fall back to the user's "Self" profile, creating it if
    // this is their very first time here at all.
    const [profile, profiles] = await Promise.all([
      profileIdParam ? getMutualFundProfileById(me.userId, profileIdParam) : Promise.resolve(null),
      listMutualFundProfiles(me.userId),
    ]);
    // Same as ensureSelfProfile(), reusing the list just read.
    const active = profile ?? profiles[0] ?? (await createMutualFundProfile(me.userId, "Self"));
    if (!profiles.some((p) => p.id === active.id)) profiles.push(active);
    const list = await listMutualFundEntries(me.userId, active.id);
    return { activeProfile: active, entries: list, allProfiles: profiles };
  });
  const { dashboard, byYear, rows } = buildMutualFundView(entries);

  return (
    <>
      <PageHeader
        title="Mutual Funds"
        subtitle="Aiming for 50 Crore Mutual Fund Portfolio"
        actions={
          <div className="flex items-center gap-2">
            <ImportCsvModal profileId={activeProfile.id} />
            <ExportCsvButton entries={entries} profileName={activeProfile.name} />
            <AddEntryModal profileId={activeProfile.id} />
          </div>
        }
      />

      <ProfileTabs profiles={allProfiles} activeProfileId={activeProfile.id} />

      <MutualFundDashboard dashboard={dashboard} rows={rows} />

      {dashboard.latestMonth && dashboard.currentValue != null && (
        <>
          <GoalTracker
            storageKey={`mj-mf-goal-${activeProfile.id}`}
            current={dashboard.currentValue}
            monthly={currentMonthlySip(entries)}
            latestMonth={dashboard.latestMonth}
            xirrPct={dashboard.xirrPct}
            defaultTarget={50e7}
            title={`${activeProfile.name} · goal tracker`}
          />
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <ReturnsHeatmap years={returnsByYear(monthlyReturns(entries))} />
            <ContributionMix mix={contributionMix(entries)} gain={dashboard.gainAbs} />
          </div>
        </>
      )}

      {byYear.length === 0 ? (
        <EmptyState>No entries yet for {activeProfile.name}. Click &ldquo;+ Add entry&rdquo; to log the first month.</EmptyState>
      ) : (
        <YearGroupsView groups={byYear} />
      )}
    </>
  );
}
