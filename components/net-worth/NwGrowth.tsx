import { WealthGrowthChartLazy } from "@/components/mutual-funds/WealthGrowthChartLazy";
import { GoalTracker } from "@/components/wealth/GoalTracker";
import { compactInr } from "@/lib/format-compact-inr";
import { formatMoney, formatPct } from "@/lib/format-money";
import type { SafeSwpSustainProjection } from "@/lib/mutual-fund-stats";
import type { NetWorthDashboard, NetWorthWealthPoint, NetWorthYear } from "@/lib/net-worth-stats";
import { signed } from "./NwOverview";

function sustainText(p: SafeSwpSustainProjection): string {
  switch (p.status) {
    case "no_capital":
      return "";
    case "no_xirr":
      return "Not enough history yet to say how long it lasts.";
    case "invalid_rate":
      return "Returns so far are too negative to project.";
    case "indefinite":
      return "At your yearly return so far, it never runs out.";
    case "projected":
      return `At your yearly return so far, it lasts about ${p.years.toFixed(1)} years.`;
  }
}

/** Year by year: year-end value with how much came from new money vs the markets. */
function YearByYear({ years, latestYear }: { years: NetWorthYear[]; latestYear: number }) {
  const max = Math.max(...years.map((y) => y.endValue), 1);
  return (
    <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Year by year">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Year by year</h2>
        <span className="flex items-center gap-3 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-gold" /> money put in
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-pos" /> markets added
          </span>
        </span>
      </div>
      <ol className="flex flex-col gap-3.5">
        {[...years].reverse().map((y, i) => {
          const inShare = Math.max(0, Math.min(y.endInvested, y.endValue)) / max;
          const gainShare = Math.max(0, y.endValue - Math.max(0, y.endInvested)) / max;
          return (
            <li key={y.year} className="grid grid-cols-[3.2rem_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[3.6rem_minmax(0,1fr)_minmax(0,14rem)]">
              <div className="text-sm font-semibold tabular-nums">
                {y.year}
                {y.year === latestYear && <div className="text-[10px] font-normal text-muted">so far</div>}
              </div>
              <div className="min-w-0">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <b className="text-sm tabular-nums">{compactInr(y.endValue)}</b>
                  {y.changePct !== null && <span className={y.change >= 0 ? "text-pos" : "text-neg"}>{formatPct(y.changePct)}</span>}
                </div>
                <div className="nw-year-bar mt-1">
                  <span style={{ width: `${inShare * 100}%`, background: "var(--color-gold)", animationDelay: `${i * 60}ms` }} />
                  <span style={{ width: `${gainShare * 100}%`, background: "var(--color-pos)", animationDelay: `${i * 60 + 80}ms` }} />
                </div>
              </div>
              <div className="col-span-2 flex flex-wrap items-baseline gap-x-2 text-xs text-muted sm:col-span-1 sm:block sm:text-right">
                <div>
                  <b className={`whitespace-nowrap text-sm ${y.change >= 0 ? "text-pos" : "text-neg"}`}>{signed(y.change)}</b> {y.year === latestYear ? "so far this year" : "in the year"}
                </div>
                <div className="whitespace-nowrap">
                  {signed(y.added)} put in · <span className={y.market >= 0 ? "text-pos" : "text-neg"}>{signed(y.market)}</span> markets
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** "Growth & goal" tab: the long-run chart, year by year, the goal tracker and what it could pay. */
export function NwGrowth({
  dashboard: d,
  points,
  years,
  monthlySip,
}: {
  dashboard: NetWorthDashboard;
  points: NetWorthWealthPoint[];
  years: NetWorthYear[];
  monthlySip: number;
}) {
  if (d.latestMonth === null) return null;
  return (
    <>
      <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="How it grew">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">How it grew</h2>
          <span className="text-xs text-muted">Gold: what it&apos;s worth. Grey: money put in. The gap is what the markets added.</span>
        </div>
        <WealthGrowthChartLazy points={points.map((p) => ({ time: p.month, invested: p.invested, value: p.value, benchmark: null }))} />
      </section>

      {years.length > 0 && <YearByYear years={years} latestYear={Number(d.latestMonth.slice(0, 4))} />}

      {d.currentValue > 0 && (
        <div className="grid grid-cols-1 gap-5 2xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <GoalTracker
            storageKey="mj-networth-goal"
            current={d.currentValue}
            monthly={monthlySip}
            latestMonth={d.latestMonth}
            xirrPct={d.xirrPct}
            defaultTarget={50e7}
            title="Family goal tracker"
          />
          <section className="mj-wealth-card flex flex-col gap-3 rounded-2xl border p-5 sm:p-6" aria-label="What it could pay you">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">What it could pay you</h2>
            <div className="flex items-center gap-3">
              <span className="text-4xl" aria-hidden="true">
                🏖️
              </span>
              <div>
                <div className="text-3xl font-semibold tabular-nums">{formatMoney("IN", d.safeSwpMonthly)}/mo</div>
                <div className="text-xs text-muted">{compactInr(d.safeSwpMonthly * 12)} a year, before tax</div>
              </div>
            </div>
            <p className="text-sm text-muted">{sustainText(d.safeSwpSustain)}</p>
            <p className="mt-auto text-[11px] leading-relaxed text-muted">
              The classic &ldquo;4% rule&rdquo;: take 4% of today&apos;s total each year, paid monthly. The &ldquo;lasts&rdquo; estimate keeps that amount fixed and grows the rest at your combined yearly return. A rule of thumb only: NPS, PF and Zerodha each have their own withdrawal rules.
            </p>
          </section>
        </div>
      )}
    </>
  );
}
