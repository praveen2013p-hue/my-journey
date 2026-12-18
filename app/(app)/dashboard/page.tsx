import { Suspense } from "react";
import { GlanceStrip } from "@/components/dashboard/GlanceStrip";
import { MarketSnapshotCard } from "@/components/dashboard/MarketSnapshotCard";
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
import { MoneyBrief } from "@/components/dashboard/MoneyBrief";
import { buildAttention, netWorthDeltas, receivedWithin } from "@/lib/money-brief";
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

/** e.g. "Good morning · Sunday, 13 December 2026", in India time. */
function dashboardSubtitle(): string {
  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(now));
  const greeting = hour < 5 ? "Good night" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const date = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(now);
  return `${greeting} · ${date}`;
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
      // Speed (Dec 2026): the market snapshot is a live Yahoo call.
      // It starts now with everything else but the page no longer waits
      // for it - its card streams in on its own (MarketSnapshotSection).
      Promise.resolve(startMarketSnapshot()),
      listTvInboxAlerts(30).catch(() => []),
    ]),
  );
  const clock = istClockNow();
  const quotes = (quoteRows.length > 0 ? quoteRows : QUOTE_SEED).map((q) => ({ text: q.text, author: q.author }));
  const byCategory: Partial<Record<LifeEntryCategory, LifeEntryRow[]>> = {};
  for (const e of lifeEntries) (byCategory[e.category] ??= []).push(e);
  const agenda = buildAgenda(byCategory, istToday());

  const todayKey = istToday();
  const tvItems = tvAlerts.map(toTvInboxItem);
  const newTv = receivedWithin(tvItems);
  const attention = buildAttention({
    vault: vaultReminders,
    agenda,
    latestNetWorthMonth: netWorth.dashboard.latestMonth,
    monthlySip: netWorth.monthlySip,
    todayKey,
  });
  const deltas = netWorthDeltas(netWorth.chartPoints);

  return (
    <>
      <PageHeader title="Dashboard" subtitle={dashboardSubtitle()} />

      <LiveQuote quotes={quotes} initialClock={clock} />

      {/* Order (Dec 2026 final pass): money first, then the trading
          businesses and market mood at a glance, then market detail and
          inboxes, and the reflective Words of the day last. */}
      <div className="mj-stagger flex flex-col gap-5">
        <MoneyBrief
          netWorth={netWorth.dashboard.latestMonth ? netWorth.dashboard.currentValue : null}
          deltas={deltas}
          india={indiaEarnings}
          us={usEarnings}
          newAlerts={newTv}
          alertCount={newTv.length}
          attention={attention}
        />

        <WealthBrief view={netWorth} agenda={agenda} />

        <GlanceStrip
          india={indiaEarnings}
          us={usEarnings}
          topSector={data.topSectors[0] ?? null}
          nextReminder={vaultReminders[0] ?? null}
        />

        <Suspense fallback={<MarketSnapshotSkeleton />}>
          <MarketSnapshotSection snapshot={snapshot.promise} />
        </Suspense>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <TopSectorsCard sectors={data.topSectors} />
          <TvAlertsCard items={tvItems.slice(0, 5)} />
        </div>

        <VaultRemindersCard reminders={vaultReminders.slice(1)} />

        <WordOfTheDay dateKey={clock.dateKey} words={wordsForDate(clock.dateKey)} initialSentences={wordSentences} />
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
