import "@/components/nps/nps.css";
import { AddEntryModal } from "@/components/nps/AddEntryModal";
import { GrowingPlant } from "@/components/nps/Cartoons";
import { GrowthProjection } from "@/components/nps/GrowthProjection";
import { NpsOverview } from "@/components/nps/NpsOverview";
import { NpsTabs } from "@/components/nps/NpsTabs";
import { WealthGrowthChartLazy } from "@/components/nps/WealthGrowthChartLazy";
import { WithdrawalPlanner } from "@/components/nps/WithdrawalPlanner";
import { WithdrawalsPanel } from "@/components/nps/WithdrawalsPanel";
import { YearGroupsView } from "@/components/nps/YearGroupsView";
import { PageHeader } from "@/components/PageHeader";
import { loadForSession } from "@/lib/auth/dal";
import { listNpsEntries } from "@/lib/db/nps";
import { buildNpsView } from "@/lib/nps-stats";
import { contributionMix, currentMonthlySip, monthlyReturns, returnsByYear } from "@/lib/wealth-insights";
import { ContributionMix } from "@/components/wealth/ContributionMix";
import { ReturnsHeatmap } from "@/components/wealth/ReturnsHeatmap";

export default async function NpsPage() {
  const [, entries] = await loadForSession((me) => listNpsEntries(me.userId));
  const { dashboard, byYear, rows } = buildNpsView(entries);

  const header = (
    <PageHeader title="NPS" subtitle="Your NPS: how it grows, what you can take out, and the pension it can buy" actions={<AddEntryModal />} />
  );

  if (entries.length === 0) {
    return (
      <>
        {header}
        <section className="mj-wealth-card grid grid-cols-1 items-center gap-6 rounded-2xl border p-6 sm:grid-cols-[1fr_240px] sm:p-8" aria-label="Start tracking your NPS">
          <div>
            <h2 className="font-serif text-2xl font-semibold">Plant your first seed</h2>
            <p className="mt-2 text-sm text-muted">
              Add a month with what you put in and the value from your NPS statement. Each month you add grows a new leaf; gains turn into fruit. Growth, withdrawals and the pension planner light up from there.
            </p>
            <div className="mt-4">
              <AddEntryModal />
            </div>
          </div>
          <GrowingPlant size={0} steps={0} fruits={0} grewThisMonth={false} />
        </section>
      </>
    );
  }

  const totalAdded = entries.reduce((s, e) => s + e.amount_added, 0);
  const totalWithdrawn = entries.reduce((s, e) => s + e.withdrawal, 0);
  const latestSip = currentMonthlySip(entries);
  const base = {
    currentValue: dashboard.currentValue ?? 0,
    asOf: dashboard.latestMonth!,
    firstMonth: entries[0].month,
    latestSip,
  };
  const chartPoints = rows.map((r) => ({ time: r.entry.month, invested: r.cumulativeInvested, value: r.entry.current_value }));

  return (
    <>
      {header}
      <NpsTabs
        panels={{
          overview: (
            <NpsOverview
              dashboard={dashboard}
              totalAdded={totalAdded}
              totalWithdrawn={totalWithdrawn}
              latestSip={latestSip}
              props={{ base, entries }}
            />
          ),
          growth: (
            <>
              <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Wealth growth">
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">How it grew</h2>
                  <span className="text-xs text-muted">Withdrawals bring the &ldquo;net invested&rdquo; line down</span>
                </div>
                <WealthGrowthChartLazy points={chartPoints} labels={{ value: "NPS value", invested: "Net invested (put in − taken out)" }} />
              </section>
              <GrowthProjection base={base} entries={entries} />
              {entries.length > 1 && (
                <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                  <ReturnsHeatmap years={returnsByYear(monthlyReturns(entries))} />
                  <ContributionMix mix={contributionMix(entries)} gain={dashboard.gainAbs} />
                </div>
              )}
              <YearGroupsView groups={byYear} />
            </>
          ),
          withdrawals: <WithdrawalsPanel base={base} entries={entries} />,
          planner: <WithdrawalPlanner base={base} entries={entries} />,
        }}
      />
    </>
  );
}
