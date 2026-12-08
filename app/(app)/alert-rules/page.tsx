import { AlertRulesPanel } from "@/components/alert-rules/AlertRulesPanel";
import { BreakoutsTabs } from "@/components/breakouts/Tabs";
import { PageHeader } from "@/components/PageHeader";
import { verifySession } from "@/lib/auth/dal";
import { listAlertRules } from "@/lib/db/alert-rules";
import { listSectorMap } from "@/lib/db/sector-map";
import { listWatchlist } from "@/lib/db/watchlist";

export default async function AlertRulesPage() {
  const session = await verifySession();
  const [rules, watchlist, sectorMapIn, sectorMapUs] = await Promise.all([
    listAlertRules(session.userId),
    listWatchlist(session.userId),
    listSectorMap("IN"),
    listSectorMap("US"),
  ]);

  const sectorMap = [...sectorMapIn, ...sectorMapUs];
  const sectorOptions = Array.from(new Set(sectorMap.filter((s) => s.kind === "sector").map((s) => s.display_name))).sort();
  const industryOptions = Array.from(
    new Set(sectorMap.filter((s) => s.kind === "industry").map((s) => s.display_name)),
  ).sort();

  return (
    <>
      <PageHeader title="Alert Rules" />
      <BreakoutsTabs active="rules" queryString="" watchlistCount={watchlist.length} rulesCount={rules.length} />
      <AlertRulesPanel rules={rules} sectorOptions={sectorOptions} industryOptions={industryOptions} />
    </>
  );
}
