import { AddCashFlowModal } from "@/components/capital/AddCashFlowModal";
import { AddExecutionModal } from "@/components/capital/AddExecutionModal";
import { CapitalOverview } from "@/components/capital/CapitalOverview";
import { CashFlowsTable } from "@/components/capital/CashFlowsTable";
import { ImportLegacyButton } from "@/components/capital/ImportLegacyButton";
import { MonthlyPnlSection } from "@/components/capital/MonthlyPnlSection";
import { TradeExecutionsTable } from "@/components/capital/TradeExecutionsTable";
import { TradingScorecard } from "@/components/capital/TradingScorecard";
import { DataFreshnessStrip } from "@/components/DataFreshnessStrip";
import { PageHeader } from "@/components/PageHeader";
import { verifySession } from "@/lib/auth/dal";
import { getCapitalTrackerPageData } from "@/lib/capital-tracker-data";
import { listUsTradingCapitalEntries } from "@/lib/db/us-trading-capital";
import { getFreshnessData } from "@/lib/freshness-data";

export default async function UsMarketBusinessPage() {
  const session = await verifySession();

  const [freshness, data, legacyEntries] = await Promise.all([
    getFreshnessData(),
    getCapitalTrackerPageData(session.userId, "US"),
    listUsTradingCapitalEntries(session.userId),
  ]);

  const canImportLegacy = legacyEntries.length > 0 && data.cashFlows.length === 0;

  return (
    <>
      <DataFreshnessStrip {...freshness} />
      <PageHeader
        title="US Market Business"
        subtitle="Deposits, trades and positions in your US swing-trading account"
        actions={
          <>
            <AddCashFlowModal market="US" />
            <AddExecutionModal market="US" strategyTagNames={data.strategyTagNames} />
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

      <CapitalOverview
        market="US"
        positions={data.positions}
        cashFlows={data.cashFlows}
        cashBalance={data.cashBalance}
        netContributions={data.netContributions}
      />

      <TradingScorecard market="US" closedLots={data.closedLots} />

      <MonthlyPnlSection market="US" years={data.monthlyRealizedPnl} />


      <details className="group rounded-xl border border-border bg-panel" open>
        <summary className="flex cursor-pointer select-none list-none items-center justify-between gap-3 px-5 py-4">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">Deposits &amp; withdrawals</span>
          <span className="text-xs text-muted">
            {data.cashFlows.length} entr{data.cashFlows.length === 1 ? "y" : "ies"}
          </span>
        </summary>
        <div className="border-t border-border p-3">
          <CashFlowsTable market="US" cashFlows={data.cashFlows} />
        </div>
      </details>

      <details className="group rounded-xl border border-border bg-panel" open>
        <summary className="flex cursor-pointer select-none list-none items-center justify-between gap-3 px-5 py-4">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">Trades</span>
          <span className="text-xs text-muted">
            {data.executions.length} execution{data.executions.length === 1 ? "" : "s"}
          </span>
        </summary>
        <div className="border-t border-border p-3">
          <div className="mb-3 flex justify-end">
            <AddExecutionModal
              market="US"
              strategyTagNames={data.strategyTagNames}
              initialSide="sell"
              buttonLabel="+ Log sell"
              symbolOptions={data.positions.map((p) => p.symbol)}
            />
          </div>
          <TradeExecutionsTable
            market="US"
            executions={data.executions}
            closedLots={data.closedLots}
            openLots={data.openLots}
            unmatchedSells={data.unmatchedSells}
          />
        </div>
      </details>
    </>
  );
}
