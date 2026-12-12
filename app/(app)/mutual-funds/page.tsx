import "@/components/nps/nps.css";
import "@/components/mutual-funds/mf.css";
import { AddEntryModal } from "@/components/mutual-funds/AddEntryModal";
import { ExportCsvButton } from "@/components/mutual-funds/ExportCsvButton";
import { ImportCsvModal } from "@/components/mutual-funds/ImportCsvModal";
import { MfOverview } from "@/components/mutual-funds/MfOverview";
import { MfPlanner } from "@/components/mutual-funds/MfPlanner";
import { MfPlanProvider, type MfBase } from "@/components/mutual-funds/mf-plan";
import { MfTabs } from "@/components/mutual-funds/MfTabs";
import { Snowball } from "@/components/mutual-funds/MfCartoons";
import { ProfileTabs } from "@/components/mutual-funds/ProfileTabs";
import { SwpPanel, type SwpSource } from "@/components/mutual-funds/SwpPanel";
import { WealthGrowthChartLazy } from "@/components/mutual-funds/WealthGrowthChartLazy";
import { YearGroupsView } from "@/components/mutual-funds/YearGroupsView";
import { PageHeader } from "@/components/PageHeader";
import { loadForSession } from "@/lib/auth/dal";
import { createMutualFundProfile, getMutualFundProfileById, listMutualFundProfiles } from "@/lib/db/mutual-fund-profiles";
import { listMutualFundEntriesByProfile } from "@/lib/db/mutual-funds";
import { buildMutualFundView, computeBenchmarkSeries } from "@/lib/mutual-fund-stats";
import { yearsBetween } from "@/lib/nps-withdrawal";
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

  const [, { activeProfile, entries, allProfiles, swpSources }] = await loadForSession(async (me) => {
    // No ?profile= yet (first visit, or a bookmark from before profiles
    // existed) - fall back to the user's "Self" profile, creating it if
    // this is their very first time here at all.
    // Speed (Dec 2026): the entries are read in the same trip as the
    // profiles (all of this user's entries, grouped by profile, in one
    // query) instead of waiting for the profile list first.
    const [profile, profiles, entriesByProfile] = await Promise.all([
      profileIdParam ? getMutualFundProfileById(me.userId, profileIdParam) : Promise.resolve(null),
      listMutualFundProfiles(me.userId),
      listMutualFundEntriesByProfile(me.userId),
    ]);
    // Same as ensureSelfProfile(), reusing the list just read.
    const active = profile ?? profiles[0] ?? (await createMutualFundProfile(me.userId, "Self"));
    if (!profiles.some((p) => p.id === active.id)) profiles.push(active);
    const list = entriesByProfile.get(active.id) ?? [];
    // Withdrawal tab "whose portfolio": each profile's latest value, from
    // the entries already read above (no extra query).
    const sources: SwpSource[] = profiles.flatMap((p) => {
      const rows = entriesByProfile.get(p.id) ?? [];
      if (rows.length === 0) return [];
      const latest = rows.reduce((a, b) => (b.month > a.month ? b : a));
      return [{ id: p.id, name: p.name, currentValue: latest.current_value, asOf: latest.month }];
    });
    return { activeProfile: active, entries: list, allProfiles: profiles, swpSources: sources };
  });
  const { dashboard, byYear, rows } = buildMutualFundView(entries);

  const header = (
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
  );

  if (dashboard.latestMonth === null || dashboard.currentValue === null) {
    return (
      <>
        {header}
        <ProfileTabs profiles={allProfiles} activeProfileId={activeProfile.id} />
        <section className="mj-wealth-card grid grid-cols-1 items-center gap-6 rounded-2xl border p-6 sm:grid-cols-[1fr_260px] sm:p-8" aria-label={`Start tracking ${activeProfile.name}'s mutual funds`}>
          <div>
            <h2 className="font-serif text-2xl font-semibold">Start the snowball</h2>
            <p className="mt-2 text-sm text-muted">
              No entries yet for {activeProfile.name}. Add a month with what you put in and the portfolio value. The snowball grows as the money does; the SWP calculator and the planner light up from there.
            </p>
            <div className="mt-4">
              <AddEntryModal profileId={activeProfile.id} />
            </div>
          </div>
          <Snowball size={0} coins={0} sparkles={0} />
        </section>
      </>
    );
  }

  const totalAdded = entries.reduce((s, e) => s + e.amount_added, 0);
  const totalWithdrawn = entries.reduce((s, e) => s + e.withdrawal, 0);
  const latestSip = currentMonthlySip(entries);
  const base: MfBase = {
    profileId: activeProfile.id,
    profileName: activeProfile.name,
    currentValue: dashboard.currentValue,
    asOf: dashboard.latestMonth,
    firstMonth: entries[0].month,
    latestSip,
    xirrPct: dashboard.xirrPct,
    totalInvested: dashboard.totalInvested ?? 0,
    gainAbs: dashboard.gainAbs ?? 0,
    gainPct: dashboard.gainPct,
  };

  // `computeBenchmarkSeries` re-sorts by month ascending, same as `rows`, so the two line up by index.
  const benchmarkSeries = computeBenchmarkSeries(rows.map((r) => r.entry));
  const chartPoints = rows.map((r, i) => ({
    time: r.entry.month,
    invested: r.cumulativeInvested,
    value: r.entry.current_value,
    benchmark: benchmarkSeries[i]?.value ?? null,
  }));

  return (
    <>
      {header}
      <ProfileTabs profiles={allProfiles} activeProfileId={activeProfile.id} />
      <MfPlanProvider base={base}>
        <MfTabs
          panels={{
            overview: (
              <>
                <MfOverview
                  dashboard={dashboard}
                  totalAdded={totalAdded}
                  totalWithdrawn={totalWithdrawn}
                  latestSip={latestSip}
                  years={yearsBetween(entries[0].month, dashboard.latestMonth) + 1}
                  profileName={activeProfile.name}
                />
                <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Wealth growth">
                  <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">How it grew</h2>
                    <span className="text-xs text-muted">Your value vs money put in vs the same money in the Nifty 50</span>
                  </div>
                  <WealthGrowthChartLazy points={chartPoints} />
                </section>
                <GoalTracker
                  storageKey={`mj-mf-goal-${activeProfile.id}`}
                  current={dashboard.currentValue}
                  monthly={latestSip}
                  latestMonth={dashboard.latestMonth}
                  xirrPct={dashboard.xirrPct}
                  defaultTarget={50e7}
                  title={`${activeProfile.name} · goal tracker`}
                />
                <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                  <ReturnsHeatmap years={returnsByYear(monthlyReturns(entries))} />
                  <ContributionMix mix={contributionMix(entries)} gain={dashboard.gainAbs} />
                </div>
                <YearGroupsView groups={byYear} />
                <p className="px-1 text-[11px] leading-relaxed text-muted">
                  * Safe SWP: the classic &ldquo;4% rule&rdquo;, 4% of the latest value per year as a monthly amount. The Withdrawal tab works out what your own portfolio can pay, after tax and inflation.
                </p>
              </>
            ),
            withdrawal: <SwpPanel sources={swpSources} />,
            planner: <MfPlanner />,
          }}
        />
      </MfPlanProvider>
    </>
  );
}
