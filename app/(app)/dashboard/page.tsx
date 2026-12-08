import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/icons";
import { BusinessEarningsCard } from "@/components/dashboard/BusinessEarningsCard";
import { DashboardHero } from "@/components/dashboard/DashboardHero";
import { MarketSnapshotCard } from "@/components/dashboard/MarketSnapshotCard";
import { RegimeCard } from "@/components/dashboard/RegimeCard";
import { TopSectorsCard } from "@/components/dashboard/TopSectorsCard";
import { TriggersCard } from "@/components/dashboard/TriggersCard";
import { VaultRemindersCard } from "@/components/dashboard/VaultRemindersCard";
import { DataFreshnessStrip } from "@/components/DataFreshnessStrip";
import { PageHeader } from "@/components/PageHeader";
import { verifySession } from "@/lib/auth/dal";
import { getBusinessEarnings } from "@/lib/business-earnings-data";
import { getDashboardData } from "@/lib/dashboard-data";
import { getDistributionDayCount } from "@/lib/distribution-days";
import { getFreshnessData } from "@/lib/freshness-data";
import { getMarketSnapshot } from "@/lib/market-snapshot";
import { getUpcomingVaultReminders } from "@/lib/vault/reminders";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>;
}) {
  const session = await verifySession();
  const { week } = await searchParams;
  const [freshness, data, indiaSnapshot, usSnapshot, indiaDistDays, usDistDays, indiaEarnings, usEarnings, vaultReminders] =
    await Promise.all([
      getFreshnessData(),
      getDashboardData(week),
      getMarketSnapshot("IN"),
      getMarketSnapshot("US"),
      getDistributionDayCount("IN"),
      getDistributionDayCount("US"),
      getBusinessEarnings(session.userId, "IN"),
      getBusinessEarnings(session.userId, "US"),
      getUpcomingVaultReminders(),
    ]);

  return (
    <>
      <DataFreshnessStrip {...freshness} />
      <PageHeader
        title="Dashboard"
        subtitle={`Week ending ${data.weekEnding ?? "— none yet"}`}
        actions={
          <>
            <Link
              href={`/dashboard?week=${data.prevWeek}`}
              className="flex min-h-[44px] items-center gap-2 rounded-lg border border-border-strong bg-panel-alt px-3.5 text-text hover:bg-panel"
            >
              <ChevronLeftIcon /> Prev week
            </Link>
            <Link
              href={`/dashboard?week=${data.nextWeek}`}
              className="flex min-h-[44px] items-center gap-2 rounded-lg border border-border-strong bg-panel-alt px-3.5 text-text hover:bg-panel"
            >
              Next week <ChevronRightIcon />
            </Link>
          </>
        }
      />

      <DashboardHero triggers={data.triggers} weekEnding={data.weekEnding} />

      <MarketSnapshotCard
        india={indiaSnapshot}
        us={usSnapshot}
        indiaDistributionDays={indiaDistDays.count}
        usDistributionDays={usDistDays.count}
      />

      <BusinessEarningsCard india={indiaEarnings} us={usEarnings} />

      <VaultRemindersCard reminders={vaultReminders} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <TriggersCard triggers={data.triggers} weekEnding={data.weekEnding} />
        <RegimeCard />
      </div>

      <TopSectorsCard sectors={data.topSectors} />
    </>
  );
}
