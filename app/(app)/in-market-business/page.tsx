import { AddCashFlowModal } from "@/components/capital/AddCashFlowModal";
import { AddExecutionModal } from "@/components/capital/AddExecutionModal";
import { CapitalOverview } from "@/components/capital/CapitalOverview";
import { CashFlowsTable } from "@/components/capital/CashFlowsTable";
import { MonthlyPnlSection } from "@/components/capital/MonthlyPnlSection";
import { TradeExecutionsTable } from "@/components/capital/TradeExecutionsTable";
import { TradeInsights } from "@/components/capital/TradeInsights";
import { TradingScorecard } from "@/components/capital/TradingScorecard";
import { StockChartHost } from "@/components/chart/StockChart";
import { PageHeader } from "@/components/PageHeader";
import { ExportTradesButton } from "@/components/capital/ExportTradesButton";
import { loadForSession } from "@/lib/auth/dal";
import { getCapitalTrackerPageData } from "@/lib/capital-tracker-data";

export default async function InMarketBusinessPage() {
  const [, data] = await loadForSession((me) => getCapitalTrackerPageData(me.userId, "IN"));

  const providerSymbols = Object.fromEntries(data.positions.map((p) => [p.symbol, p.providerSymbol]));
  const holdings = Object.fromEntries(data.positions.map((p) => [p.symbol, p.qty]));

  return (
    <>
      <PageHeader
        title="Indian Market Business"
        subtitle="Deposits, trades and positions in your Indian swing-trading account"
        actions={
          <>
            <AddCashFlowModal market="IN" />
            <AddExecutionModal
              market="IN"
              strategyTagNames={data.strategyTagNames}
              symbolOptions={data.positions.map((p) => p.symbol)}
              holdings={holdings}
              providerSymbols={providerSymbols}
            />
          </>
        }
      />

      {data.unmatchedSells.length > 0 && (
        <div className="rounded-[10px] border border-neg-border bg-neg-wash px-4 py-3 text-sm text-neg">
          {data.unmatchedSells.length} sell{data.unmatchedSells.length === 1 ? "" : "s"} couldn&apos;t be fully
          matched to a buy - you may have logged a sell for more shares than you held. Check{" "}
          {data.unmatchedSells.map((s) => s.symbol).join(", ")} in your trades below.
        </div>
      )}

      <CapitalOverview
        market="IN"
        positions={data.positions}
        cashFlows={data.cashFlows}
        cashBalance={data.cashBalance}
        netContributions={data.netContributions}
        strategyTagNames={data.strategyTagNames}
      />

      <TradingScorecard market="IN" closedLots={data.closedLots} />

      <TradeInsights market="IN" closedLots={data.closedLots} tagNames={data.strategyTagLabels} />

      <MonthlyPnlSection market="IN" years={data.monthlyRealizedPnl} />


      <details className="group rounded-xl border border-border bg-panel" open>
        <summary className="flex cursor-pointer select-none list-none items-center justify-between gap-3 px-5 py-4">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted">Deposits &amp; withdrawals</span>
          <span className="text-xs text-muted">
            {data.cashFlows.length} entr{data.cashFlows.length === 1 ? "y" : "ies"}
          </span>
        </summary>
        <div className="border-t border-border p-3">
          <CashFlowsTable market="IN" cashFlows={data.cashFlows} />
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
          <div className="mb-3 flex flex-wrap justify-end gap-2">
            <ExportTradesButton market="IN" />
            <AddExecutionModal
              market="IN"
              strategyTagNames={data.strategyTagNames}
              initialSide="sell"
              buttonLabel="+ Log sell"
              symbolOptions={data.positions.map((p) => p.symbol)}
              holdings={holdings}
              providerSymbols={providerSymbols}
            />
          </div>
          <TradeExecutionsTable
            market="IN"
            executions={data.executions}
            closedLots={data.closedLots}
            openLots={data.openLots}
            unmatchedSells={data.unmatchedSells}
            providerSymbols={providerSymbols}
            strategyTagNames={data.strategyTagNames}
          />
        </div>
      </details>
      <StockChartHost market="IN" executions={data.executions} />
    </>
  );
}
