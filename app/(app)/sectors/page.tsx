import "@/components/nps/nps.css";
import "@/components/sectors/sectors.css";
import Link from "next/link";
import { SectorsTable } from "@/components/sectors/SectorsTable";
import { RotationHeatmap } from "@/components/sectors/RotationHeatmap";
import { SectorLeaders } from "@/components/sectors/SectorLeaders";
import { SectorCompass } from "@/components/sectors/SectorCompass";
import { SectorSummary } from "@/components/sectors/SectorSummary";
import { SectorTabs } from "@/components/sectors/SectorTabs";
import { loadForSession } from "@/lib/auth/dal";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { seedSectorMapIfEmpty } from "@/lib/db/sector-map";
import { SECTOR_MAP_SEED } from "@/lib/sector-map-seed";
import { getSectorRotationMatrix } from "@/lib/sector-rotation";
import { summarizeSectors } from "@/lib/sector-summary";
import { getSectorsPageData } from "@/lib/sectors-page-data";
import type { Market } from "@/lib/db/schema-types";

/**
 * Sectors: a one-line answer on top, then four tabs (Compass, Leaders,
 * Ranking, History) so only one view is on screen at a time
 * (DECISIONS.md, "Sectors declutter").
 */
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

  const marketSwitch = (
    <div role="group" aria-label="Market" className="inline-flex rounded-full border border-border-strong bg-panel p-0.5 text-sm">
      {(["IN", "US"] as const).map((m) => (
        <Link
          key={m}
          href={`/sectors?market=${m}`}
          aria-current={market === m ? "page" : undefined}
          className={`mj-press rounded-full px-4 py-1.5 font-medium ${market === m ? "bg-gold-wash-strong text-gold-light" : "text-muted hover:text-text"}`}
        >
          {m === "IN" ? "India" : "US"}
        </Link>
      ))}
    </div>
  );

  return (
    <>
      <PageHeader
        title="Sectors"
        subtitle="Which sectors are strong, which are turning, and which of your stocks sit in them"
        actions={marketSwitch}
      />

      {data.weekEnding === null ? (
        <EmptyState>
          No sector snapshot received yet for {market === "IN" ? "India" : "the US"}. Once your TradingView sector
          board alert fires, this page fills in automatically.
        </EmptyState>
      ) : (
        <>
          <SectorSummary summary={summarizeSectors(data.rows)} weekEnding={data.weekEnding} />
          <SectorTabs
            panels={{
              compass: <SectorCompass rows={data.rows} historyWeeks={data.historyWeeks} />,
              leaders: <SectorLeaders rows={data.rows} />,
              ranking: <SectorsTable rows={data.rows} showKindToggle={market === "US"} market={market} />,
              history: (
                <section className="mj-wealth-card rounded-2xl border p-5 sm:p-7" aria-label="Sector rotation">
                  <h2 className="font-serif text-xl font-semibold">Sector rotation</h2>
                  <p className="mb-4 mt-1 text-xs text-muted">
                    Each sector&apos;s RS rank by week (1 = strongest). Shows where money has been moving, not just this
                    week. Built from your weekly sector boards plus any backfill.
                  </p>
                  <RotationHeatmap matrix={rotation} />
                </section>
              ),
            }}
          />
        </>
      )}
    </>
  );
}
