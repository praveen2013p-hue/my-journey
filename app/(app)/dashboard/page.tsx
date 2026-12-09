import Link from "next/link";
import { ViewTransition } from "react";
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
import { WealthBrief } from "@/components/dashboard/WealthBrief";
import { listLifeEntries } from "@/lib/db/life-entries";
import { getNetWorthView } from "@/lib/net-worth-data";
import { buildAgenda } from "@/lib/personal-space/agenda";
import type { LifeEntryCategory, LifeEntryRow } from "@/lib/db/schema-types";

function istToday(): string {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>;
}) {
  const session = await verifySession();
  const { week } = await searchParams;
  const [
    freshness,
    data,
    indiaSnapshot,
    usSnapshot,
    indiaDistDays,
    usDistDays,
    indiaEarnings,
    usEarnings,
    vaultReminders,
    netWorth,
    lifeEntries,
  ] = await Promise.all([
      getFreshnessData(),
      getDashboardData(week),
      getMarketSnapshot("IN"),
      getMarketSnapshot("US"),
      getDistributionDayCount("IN"),
      getDistributionDayCount("US"),
      getBusinessEarnings(session.userId, "IN"),
      getBusinessEarnings(session.userId, "US"),
      getUpcomingVaultReminders(),
      getNetWorthView(session.userId),
      listLifeEntries(session.userId),
    ]);
  const byCategory: Partial<Record<LifeEntryCategory, LifeEntryRow[]>> = {};
  for (const e of lifeEntries) (byCategory[e.category] ??= []).push(e);
  const agenda = buildAgenda(byCategory, istToday());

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
              transitionTypes={["week-prev"]}
              className="mj-press flex min-h-[44px] items-center gap-2 rounded-lg border border-border-strong bg-panel-alt px-3.5 text-text hover:bg-panel"
            >
              <ChevronLeftIcon /> Prev week
            </Link>
            <Link
              href={`/dashboard?week=${data.nextWeek}`}
              transitionTypes={["week-next"]}
              className="mj-press flex min-h-[44px] items-center gap-2 rounded-lg border border-border-strong bg-panel-alt px-3.5 text-text hover:bg-panel"
            >
              Next week <ChevronRightIcon />
            </Link>
          </>
        }
      />

      <WealthBrief view={netWorth} agenda={agenda} />

      {/* Prev/next week slides the whole week's view sideways, like turning
          a page (app/globals.css .mj-week-*); keyed by week so React sees
          a new "slide" each time. Cards rise in one after another. */}
      <ViewTransition
        key={data.weekEnding ?? "none"}
        enter={{ "week-next": "mj-week-next", "week-prev": "mj-week-prev", default: "none" }}
        exit={{ "week-next": "mj-week-next", "week-prev": "mj-week-prev", default: "none" }}
        default="none"
      >
        <div className="mj-stagger flex flex-col gap-5">
          <DashboardHero
            triggers={data.triggers}
            weekEnding={data.weekEnding}
            earnings={{ IN: indiaEarnings, US: usEarnings }}
            nextReminder={vaultReminders[0] ?? null}
          />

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
        </div>
      </ViewTransition>
    </>
  );
}
