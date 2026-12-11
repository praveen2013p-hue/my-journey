import { ChangeLine } from "@/components/ChangeLine";
import { Chip } from "@/components/Chip";
import { CountUp } from "@/components/CountUp";
import { formatMoney, formatPct } from "@/lib/format-money";
import { monthLabel, type MutualFundDashboard } from "@/lib/mutual-fund-stats";
import { Snowball } from "./MfCartoons";
import { MfTeasers } from "./MfTeasers";

const money = (n: number) => formatMoney("IN", n);
const GOAL_FOR_SIZE = 50e7;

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

/** How big the snowball is drawn: log scale from ₹1 L to the ₹50 Cr goal. */
export function snowballSize(value: number): number {
  if (value <= 1e5) return 0;
  return Math.min(1, Math.log10(value / 1e5) / Math.log10(GOAL_FOR_SIZE / 1e5));
}

/** Overview tab hero: the rolling snowball, the core numbers, and a peek into the other three tabs. */
export function MfOverview({
  dashboard,
  totalAdded,
  totalWithdrawn,
  latestSip,
  years,
  profileName,
}: {
  dashboard: MutualFundDashboard;
  totalAdded: number;
  totalWithdrawn: number;
  latestSip: number;
  years: number;
  profileName: string;
}) {
  const d = dashboard;
  if (d.latestMonth === null || d.currentValue === null) return null;
  const gainUp = (d.gainAbs ?? 0) >= 0;
  const sparkles = d.gainPct !== null && d.gainPct > 0 ? Math.floor(d.gainPct / 10) : 0;
  return (
    <>
      <section className="mj-wealth-card relative overflow-hidden rounded-2xl border p-5 sm:p-6" aria-label="Mutual fund overview">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
          <div className="flex min-w-0 flex-col gap-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">{profileName} · mutual funds today</div>
                <span className="text-xs text-muted">As of {monthLabel(d.latestMonth)}</span>
              </div>
              <div className="mt-2 truncate text-[40px] font-semibold leading-none tabular-nums sm:text-[46px]" title={money(d.currentValue)}>
                <CountUp value={d.currentValue} format="IN" />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {d.xirrPct !== null && <Chip variant={d.xirrPct >= 12 ? "green" : d.xirrPct >= 8 ? "amber" : "red"}>{formatPct(d.xirrPct)} a year (XIRR)</Chip>}
                {d.gainPct !== null && <Chip variant={gainUp ? "green" : "red"}>{formatPct(d.gainPct)} on money in</Chip>}
                {latestSip > 0 && <Chip variant="gold">{money(latestSip)}/mo SIP</Chip>}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Money put in" value={money(totalAdded)} hint="SIP + lumpsum + STP" />
              <Stat label="Taken out" value={money(totalWithdrawn)} hint={totalWithdrawn > 0 ? "All withdrawals" : "Nothing yet"} />
              <Stat label="Net invested" value={money(d.totalInvested ?? 0)} hint="Put in − taken out" />
              <Stat label="Market added" value={money(d.gainAbs ?? 0)} tone={gainUp ? "pos" : "neg"} hint={`${formatPct(d.gainPct)} of net invested`} />
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-xl border border-border-strong bg-panel-alt p-3 sm:grid-cols-3">
              <ChangeLine label="vs last month" change={d.vsLastMonth} market="IN" />
              <ChangeLine label="vs same month last year" change={d.vsLastYear} market="IN" />
              <div className="min-w-0" title="The classic 4% rule: 4% of today's value per year, shown per month">
                <div className="text-xs text-muted">Safe SWP (4% rule)*</div>
                <div className="mt-1 truncate text-sm font-semibold tabular-nums">{money(d.safeSwpMonthly ?? 0)}/mo</div>
              </div>
            </div>
          </div>

          <div className="mx-auto w-full max-w-[260px] sm:max-w-[320px] lg:max-w-none">
            <Snowball size={snowballSize(d.currentValue)} coins={years} sparkles={sparkles} />
            <div className="mt-2 text-center">
              <div className="font-serif text-base font-semibold text-gold-light">Your compounding snowball</div>
              <div className="mt-1 flex flex-wrap justify-center gap-1.5 text-[11px]">
                <span className="rounded-full border border-gold-border bg-gold-wash px-2 py-0.5 text-gold-light">🪙 {years} coin{years === 1 ? "" : "s"} · one per year rolling</span>
                <span className="rounded-full border border-pos-border bg-pos-wash px-2 py-0.5 text-pos">✨ {sparkles} sparkle{sparkles === 1 ? "" : "s"} · one per 10% gain</span>
              </div>
              <p className="mt-1.5 text-[11px] text-muted">It grows bigger the closer you get to ₹50 Cr. Keep it rolling and it picks up speed on its own.</p>
            </div>
          </div>
        </div>
      </section>

      <MfTeasers />
    </>
  );
}
