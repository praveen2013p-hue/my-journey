import Link from "next/link";
import { SectorsTable } from "@/components/sectors/SectorsTable";
import { RotationHeatmap } from "@/components/sectors/RotationHeatmap";
import { SectorLeaders } from "@/components/sectors/SectorLeaders";
import { SectorCompass } from "@/components/sectors/SectorCompass";
import { loadForSession } from "@/lib/auth/dal";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { seedSectorMapIfEmpty } from "@/lib/db/sector-map";
import { SECTOR_MAP_SEED } from "@/lib/sector-map-seed";
import { getSectorRotationMatrix } from "@/lib/sector-rotation";
import { getSectorsPageData } from "@/lib/sectors-page-data";
import type { Market } from "@/lib/db/schema-types";

export default async function SectorsPage({
  searchParams,
}: {
  searchParams: Promise<{ market?: string }>;
}) {
  const { market: marketParam } = await searchParams;
  const market: Market = marketParam === "US" ? "US" : "IN";

  // The seed check runs alongside the first sector reads; anything that
  // reads the sector map waits for it.
  const sectorMapReady = seedSectorMapIfEmpty(SECTOR_MAP_SEED);
  const [, [data, rotation]] = await loadForSession((me) =>
    Promise.all([
      getSectorsPageData(market, sectorMapReady, me.userId),
      sectorMapReady.then(() => getSectorRotationMatrix(market)),
    ]),
  );

  return (
    <>
      <PageHeader
        title="Sectors"
        subtitle="Where money is flowing and where relative strength is improving · benchmark Nifty 500 / S&P 500"
      />

      <div className="flex gap-2">
        <Link
          href="/sectors?market=IN"
          className={`rounded-full border px-3.5 py-1.5 font-medium ${market === "IN" ? "border-gold-border bg-gold-wash-strong text-gold-light" : "border-border-strong text-muted"}`}
        >
          India
        </Link>
        <Link
          href="/sectors?market=US"
          className={`rounded-full border px-3.5 py-1.5 font-medium ${market === "US" ? "border-gold-border bg-gold-wash-strong text-gold-light" : "border-border-strong text-muted"}`}
        >
          US
        </Link>
      </div>

      {data.weekEnding === null ? (
        <EmptyState>
          No sector snapshot received yet for {market === "IN" ? "India" : "the US"}. Once your TradingView sector
          board alert fires, this page fills in automatically.
        </EmptyState>
      ) : (
        <>
          <div className="text-xs text-muted">Latest sector board: week ending {data.weekEnding}</div>
          <SectorCompass rows={data.rows} historyWeeks={data.historyWeeks} />
          <SectorLeaders rows={data.rows} />
          <SectorsTable rows={data.rows} showKindToggle={market === "US"} market={market} />
        </>
      )}

      <div className="text-xs text-muted">
        1W columns compare this week with last week: price change of the sector index, change in Mansfield RS
        points, change in traded value vs last week, and how many places the sector moved in the ranking. RS history
        is built from your weekly sector snapshots plus any backfill.
      </div>

      <div>
        <h2 className="mb-2 text-sm font-semibold">Sector rotation</h2>
        <p className="mb-3 text-xs text-muted">
          Each sector&apos;s RS rank by week (1 = strongest that week) - where money has been rotating, not just
          this week&apos;s snapshot. Sectors only (not industries).
        </p>
        <RotationHeatmap matrix={rotation} />
      </div>
    </>
  );
}
