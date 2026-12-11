import { BreakoutsTabs } from "@/components/breakouts/Tabs";
import { PageHeader } from "@/components/PageHeader";
import { WatchlistTable } from "@/components/watchlist/WatchlistTable";
import { loadForSession } from "@/lib/auth/dal";
import { listAlertRules } from "@/lib/db/alert-rules";
import { getWatchlistPageData } from "@/lib/watchlist-data";

export default async function WatchlistPage() {
  const [, [rows, rules]] = await loadForSession((me) =>
    Promise.all([getWatchlistPageData(me.userId), listAlertRules(me.userId)]),
  );

  return (
    <>
      <PageHeader title="Watchlist" />
      <BreakoutsTabs active="watchlist" queryString="" watchlistCount={rows.length} rulesCount={rules.length} />
      <WatchlistTable rows={rows} />
    </>
  );
}
