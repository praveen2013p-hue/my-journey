import { ChangeLine } from "@/components/ChangeLine";
import { Chip } from "@/components/Chip";
import { CountUp } from "@/components/CountUp";
import { formatMoney, formatPct } from "@/lib/format-money";
import { monthLabel, type NpsDashboard } from "@/lib/nps-stats";
import { plantGrowth, GAIN_PCT_PER_FRUIT } from "@/lib/nps-withdrawal";
import { GrowingPlant } from "./Cartoons";
import { OverviewTeasers } from "./OverviewTeasers";

const money = (n: number) => formatMoney("IN", n);

function Stat({ label, value, tone, hint }: { label: string; value: string; tone?: "pos" | "neg"; hint?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-panel-alt/70 p-3">
      <div className="text-xs text-muted">{label}</div>
      <div className={`mt-0.5 truncate text-lg font-semibold tabular-nums ${tone === "pos" ? "text-pos" : tone === "neg" ? "text-neg" : ""}`} title={value}>
        {value}
      </div>
      {hint && <div className="truncate text-[11px] text-muted">{hint}</div>}
    </div>
  );
}

/** Overview tab: the growing sapling hero, the core numbers, and a peek into the other three tabs. */
export function NpsOverview({
  dashboard,
  totalAdded,
  totalWithdrawn,
  latestSip,
  props,
}: {
  dashboard: NpsDashboard;
  totalAdded: number;
  totalWithdrawn: number;
  latestSip: number;
  props: Parameters<typeof OverviewTeasers>[0];
}) {
  const d = dashboard;
  if (d.latestMonth === null) return null;
  const gainUp = (d.gainAbs ?? 0) >= 0;
  const plant = plantGrowth(props.entries, d.gainPct);
  return (
    <>
      <section className="mj-wealth-card relative overflow-hidden rounded-2xl border p-5 sm:p-6" aria-label="NPS overview">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
          <div className="flex min-w-0 flex-col gap-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Your NPS today</div>
                <span className="text-xs text-muted">As of {monthLabel(d.latestMonth)}</span>
              </div>
              <div className="mt-2 truncate text-[40px] font-semibold leading-none tabular-nums sm:text-[46px]" title={money(d.currentValue!)}>
                <CountUp value={d.currentValue!} format="IN" />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {d.xirrPct !== null && <Chip variant={d.xirrPct >= 10 ? "green" : d.xirrPct >= 6 ? "amber" : "red"}>{formatPct(d.xirrPct)} a year (XIRR)</Chip>}
                {d.gainPct !== null && <Chip variant={gainUp ? "green" : "red"}>{formatPct(d.gainPct)} on money in</Chip>}
                {latestSip > 0 && <Chip variant="gold">{money(latestSip)}/mo going in</Chip>}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Money put in" value={money(totalAdded)} hint="Every contribution" />
              <Stat label="Taken out" value={money(totalWithdrawn)} hint={totalWithdrawn > 0 ? "All withdrawals" : "Nothing yet"} />
              <Stat label="Net invested" value={money(d.totalInvested!)} hint="Put in − taken out" />
              <Stat label="Market added" value={money(d.gainAbs!)} tone={gainUp ? "pos" : "neg"} hint={`${formatPct(d.gainPct)} of net invested`} />
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-xl border border-border-strong bg-panel-alt p-3 sm:grid-cols-3">
              <ChangeLine label="vs last month" change={d.vsLastMonth} market="IN" />
              <ChangeLine label="vs same month last year" change={d.vsLastYear} market="IN" />
              <div className="min-w-0" title="The classic 4% rule: 4% of today's value per year, shown per month">
                <div className="text-xs text-muted">Safe SWP (4% rule)*</div>
                <div className="mt-1 truncate text-sm font-semibold tabular-nums">{money(d.safeSwpMonthly!)}/mo</div>
              </div>
            </div>
          </div>

          <div className="mx-auto w-full max-w-[230px] sm:max-w-[300px] lg:max-w-none">
            <GrowingPlant size={plant.size} steps={plant.steps} fruits={plant.fruits} grewThisMonth={plant.grewThisMonth} />
            <div className="mt-1 text-center">
              <div className="font-serif text-base font-semibold capitalize text-gold-light">Your {plant.stage}</div>
              <div className="mt-1 flex flex-wrap justify-center gap-1.5 text-[11px]">
                <span className="rounded-full border border-pos-border bg-pos-wash px-2 py-0.5 text-pos">🍃 {plant.steps} leaves · one per month you add</span>
                <span className="rounded-full border border-warn-border bg-warn-wash px-2 py-0.5 text-warn">
                  🍊 {plant.fruits} fruit{plant.fruits === 1 ? "" : "s"} · one per {GAIN_PCT_PER_FRUIT}% gain
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-muted">
                {plant.grewThisMonth ? "New leaf this month (the glowing one). " : "No money added in the latest month, so no new leaf. "}A bigger month grows up to 2 leaves; a withdrawal drops one. Fully grown at 120.
              </p>
            </div>
          </div>
        </div>
      </section>

      <OverviewTeasers {...props} />

      <p className="px-1 text-[11px] leading-relaxed text-muted">
        * Safe SWP: the classic &ldquo;4% rule&rdquo;, 4% of the latest value per year as a monthly amount. A rule of thumb, not an NPS payout (NPS pays a lump sum plus an annuity, see the Planner tab).
      </p>
    </>
  );
}
