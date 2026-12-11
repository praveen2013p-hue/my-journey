import { PageHeader } from "@/components/PageHeader";
import { AllocationDonut } from "@/components/net-worth/AllocationDonut";
import { NetWorthDashboard } from "@/components/net-worth/NetWorthDashboard";
import { GoalTracker } from "@/components/wealth/GoalTracker";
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
  const d = view.dashboard;
  const monthly = view.monthlySip;

  return (
    <>
      <PageHeader title="Net Worth" subtitle="Every Mutual Fund profile, NPS, Provident Fund and Zerodha, combined" />
      <NetWorthDashboard view={view} />
      {d.latestMonth && d.currentValue > 0 && (
        <div className="grid grid-cols-1 gap-5 2xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <GoalTracker
            storageKey="mj-networth-goal"
            current={d.currentValue}
            monthly={monthly}
            latestMonth={d.latestMonth}
            xirrPct={d.xirrPct}
            defaultTarget={50e7}
            title="Family goal tracker"
          />
          <AllocationDonut rows={view.breakdown} />
        </div>
      )}
    </>
  );
}
