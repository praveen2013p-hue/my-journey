import { PageHeader } from "@/components/PageHeader";
import { WatchlistTable } from "@/components/watchlist/WatchlistTable";
import { loadForSession } from "@/lib/auth/dal";
import { getWatchlistPageData } from "@/lib/watchlist-data";

export default async function WatchlistPage() {
  const [, rows] = await loadForSession((me) => getWatchlistPageData(me.userId));

  return (
    <>
      <PageHeader title="Watchlist" />
      <WatchlistTable rows={rows} />
    </>
  );
}
