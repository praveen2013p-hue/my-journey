import "@/components/nps/nps.css";
import "@/components/mutual-funds/mf.css";
import "@/components/net-worth/net-worth.css";
import { EmptyState } from "@/components/EmptyState";
import { NwBreakdown } from "@/components/net-worth/NwBreakdown";
import { NwGrowth } from "@/components/net-worth/NwGrowth";
import { NwOverview } from "@/components/net-worth/NwOverview";
import { NwTabs } from "@/components/net-worth/NwTabs";
import { PageHeader } from "@/components/PageHeader";
import { loadForSession } from "@/lib/auth/dal";
import { getNetWorthView } from "@/lib/net-worth-data";
import { netWorthByYear } from "@/lib/net-worth-stats";

/**
 * Read-only family net worth across every Mutual Fund profile, NPS,
 * Provident Fund and Zerodha (India + US at the live dollar rate) -
 * pure aggregation of what those pages already hold, no forms, no new
 * tables. Three tabs in the NPS / Mutual Funds style (DECISIONS.md,
 * "Net Worth redesign").
 */
export default async function NetWorthPage() {
  const [, view] = await loadForSession((me) => getNetWorthView(me.userId));
  const d = view.dashboard;
  const header = <PageHeader title="Net Worth" subtitle="Everything the family owns, in one place and in plain words" />;

  if (d.latestMonth === null) {
    return (
      <>
        {header}
        <EmptyState>No entries yet anywhere - add a month to Mutual Funds, NPS or Provident Fund, or an amount in Zerodha, to see your combined net worth here.</EmptyState>
      </>
    );
  }

  const years = netWorthByYear(view.chartPoints);
  return (
    <>
      {header}
      <NwTabs
        panels={{
          overview: <NwOverview dashboard={d} classes={view.classes} years={years} monthlySip={view.monthlySip} />,
          breakdown: <NwBreakdown classes={view.classes} usd={view.usd} thisYear={new Date().getFullYear()} />,
          growth: <NwGrowth dashboard={d} points={view.chartPoints} years={years} monthlySip={view.monthlySip} />,
        }}
      />
    </>
  );
}
