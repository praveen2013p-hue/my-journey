import { Suspense } from "react";
import { BusinessEarningsCard } from "@/components/dashboard/BusinessEarningsCard";
import { DashboardHero } from "@/components/dashboard/DashboardHero";
import { MarketSnapshotCard } from "@/components/dashboard/MarketSnapshotCard";
import { RegimeCard } from "@/components/dashboard/RegimeCard";
import { TopSectorsCard } from "@/components/dashboard/TopSectorsCard";
import { TvAlertsCard } from "@/components/dashboard/TvAlertsCard";
import { listTvInboxAlerts } from "@/lib/db/alerts";
import { toTvInboxItem } from "@/lib/tv-inbox";
import { VaultRemindersCard } from "@/components/dashboard/VaultRemindersCard";
import { LiveQuote } from "@/components/inspiration/LiveQuote";
import { WordOfTheDay } from "@/components/inspiration/WordOfTheDay";
import { PageHeader } from "@/components/PageHeader";
import { loadForSession } from "@/lib/auth/dal";
import { getBusinessEarnings } from "@/lib/business-earnings-data";
import { getDashboardData } from "@/lib/dashboard-data";
import { getDistributionDayCount } from "@/lib/distribution-days";
import { getMarketSnapshot } from "@/lib/market-snapshot";
import { SkeletonBlock } from "@/components/Skeleton";
import { getUpcomingVaultReminders } from "@/lib/vault/reminders";
import { WealthBrief } from "@/components/dashboard/WealthBrief";
import { listLifeEntries } from "@/lib/db/life-entries";
import { listActiveQuotes } from "@/lib/db/quotes";
import { listWordSentences } from "@/lib/db/word-sentences";
import { istClockNow, wordsForDate } from "@/lib/inspiration/daily";
import { QUOTE_SEED } from "@/lib/quotes-seed";
import { getNetWorthView } from "@/lib/net-worth-data";
import { buildAgenda } from "@/lib/personal-space/agenda";
import type { LifeEntryCategory, LifeEntryRow } from "@/lib/db/schema-types";

function istToday(): string {
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}

/** e.g. "Sunday, 13 December 2026" in India time. */
function dashboardDate(): string {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date());
}

export default async function DashboardPage() {
  const [
    ,
    [
    data,
    indiaEarnings,
    usEarnings,
    vaultReminders,
    netWorth,
    lifeEntries,
    quoteRows,
    wordSentences,
    snapshot,
    tvAlerts,
    ],
  ] = await loadForSession((me) =>
    Promise.all([
      getDashboardData(),
      getBusinessEarnings(me.userId, "IN"),
      getBusinessEarnings(me.userId, "US"),
      getUpcomingVaultReminders(),
      getNetWorthView(me.userId),
      listLifeEntries(me.userId),
      listActiveQuotes().catch(() => []),
      listWordSentences(me.userId),
      // Speed (Dec 2026): the market snapshot is a live Kite/Yahoo call.
      // It starts now with everything else but the page no longer waits
      // for it - its card streams in on its own (MarketSnapshotSection).
      Promise.resolve(startMarketSnapshot()),
      listTvInboxAlerts(5).catch(() => []),
    ]),
  );
  const clock = istClockNow();
  const quotes = (quoteRows.length > 0 ? quoteRows : QUOTE_SEED).map((q) => ({ text: q.text, author: q.author }));
  const byCategory: Partial<Record<LifeEntryCategory, LifeEntryRow[]>> = {};
  for (const e of lifeEntries) (byCategory[e.category] ??= []).push(e);
  const agenda = buildAgenda(byCategory, istToday());

  return (
    <>
      <PageHeader title="Dashboard" subtitle={dashboardDate()} />

      <LiveQuote quotes={quotes} initialClock={clock} />

      <WealthBrief view={netWorth} agenda={agenda} />

      <WordOfTheDay dateKey={clock.dateKey} words={wordsForDate(clock.dateKey)} initialSentences={wordSentences} />

      <div className="mj-stagger flex flex-col gap-5">
        <DashboardHero
          topSector={data.topSectors[0] ?? null}
          earnings={{ IN: indiaEarnings, US: usEarnings }}
          nextReminder={vaultReminders[0] ?? null}
        />

        <Suspense fallback={<MarketSnapshotSkeleton />}>
          <MarketSnapshotSection snapshot={snapshot.promise} />
        </Suspense>

        <BusinessEarningsCard india={indiaEarnings} us={usEarnings} />

        <VaultRemindersCard reminders={vaultReminders} />

        <TvAlertsCard items={tvAlerts.map(toTvInboxItem)} />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <RegimeCard />
          <TopSectorsCard sectors={data.topSectors} />
        </div>
      </div>
    </>
  );
}

type SnapshotData = Awaited<ReturnType<typeof loadMarketSnapshot>>;

function loadMarketSnapshot() {
  return Promise.all([
    getMarketSnapshot("IN"),
    getMarketSnapshot("US"),
    getDistributionDayCount("IN"),
    getDistributionDayCount("US"),
  ]);
}

/** Wrapped in an object so awaiting the page's other reads doesn't also wait for it. */
function startMarketSnapshot(): { promise: Promise<SnapshotData> } {
  const promise = loadMarketSnapshot();
  // Surfaced where the card awaits it; this only stops an "unhandled
  // rejection" if the page itself fails first.
  promise.catch(() => {});
  return { promise };
}

async function MarketSnapshotSection({ snapshot }: { snapshot: Promise<SnapshotData> }) {
  const [india, us, indiaDistDays, usDistDays] = await snapshot;
  return (
    <MarketSnapshotCard
      india={india}
      us={us}
      indiaDistributionDays={indiaDistDays.count}
      usDistributionDays={usDistDays.count}
    />
  );
}

function MarketSnapshotSkeleton() {
  return (
    <section className="rounded-xl border border-border bg-panel p-4.5" aria-label="Market snapshot" aria-busy="true">
      <h2 className="mb-3.5 text-xs font-semibold uppercase tracking-wider text-muted">Market snapshot</h2>
      <SkeletonBlock className="h-52" />
    </section>
  );
}
