import { AddCashFlowModal } from "@/components/capital/AddCashFlowModal";
import { AddExecutionModal } from "@/components/capital/AddExecutionModal";
import { CapitalOverview } from "@/components/capital/CapitalOverview";
import { CashFlowsTable } from "@/components/capital/CashFlowsTable";
import { ImportLegacyButton } from "@/components/capital/ImportLegacyButton";
import { TradeExecutionsTable } from "@/components/capital/TradeExecutionsTable";
import { DataFreshnessStrip } from "@/components/DataFreshnessStrip";
import { PageHeader } from "@/components/PageHeader";
import { verifySession } from "@/lib/auth/dal";
import { getCapitalTrackerPageData } from "@/lib/capital-tracker-data";
import { listUsTradingCapitalEntries } from "@/lib/db/us-trading-capital";
import { getFreshnessData } from "@/lib/freshness-data";

export default async function UsTradingCapitalPage() {
  const session = await verifySession();

  const [freshness, data, legacyEntries] = await Promise.all([
    getFreshnessData(),
    getCapitalTrackerPageData(session.userId),
    listUsTradingCapitalEntries(session.userId),
  ]);

  const canImportLegacy = legacyEntries.length > 0 && data.cashFlows.length === 0;

  return (
    <>
      <DataFreshnessStrip {...freshness} />
      <PageHeader
        title="US Trading Capital"
        subtitle="Deposits, trades and positions in your US swing-trading account"
        actions={
          <>
            <AddCashFlowModal />
            <AddExecutionModal strategyTagNames={data.strategyTagNames} />
          </>
        }
      />

      {canImportLegacy && (
        <div className="flex items-center justify-between gap-3 rounded-[10px] border border-gold-border bg-gold-wash px-4 py-3 text-sm text-gold-light">
          <span>
            You have {legacyEntries.length} month{legacyEntries.length === 1 ? "" : "s"} of entries from the old
            tracker - bring them into this one as deposits/withdrawals.
          </span>
          <ImportLegacyButton />
        </div>
      )}

      {data.unmatchedSells.length > 0 && (
        <div className="rounded-[10px] border border-neg-border bg-neg-wash px-4 py-3 text-sm text-neg">
          {data.unmatchedSells.length} sell{data.unmatchedSells.length === 1 ? "" : "s"} couldn&apos;t be fully
          matched to a buy - you may have logged a sell for more shares than you held. Check{" "}
          {data.unmatchedSells.map((s) => s.symbol).join(", ")} in your trades below.
        </div>
      )}

      <CapitalOverview positions={data.positions} cashBalance={data.cashBalance} netContributions={data.netContributions} />

      <section className="flex flex-col gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Deposits &amp; withdrawals</h2>
        <CashFlowsTable cashFlows={data.cashFlows} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Trades</h2>
        <TradeExecutionsTable executions={data.executions} />
      </section>
    </>
  );
}
