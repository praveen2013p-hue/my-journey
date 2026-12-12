import { Chip } from "@/components/Chip";
import { CountUp } from "@/components/CountUp";
import { compactInr } from "@/lib/format-compact-inr";
import { formatMoney, formatPct } from "@/lib/format-money";
import { monthLabel, shiftMonth } from "@/lib/month-utils";
import type { NetWorthClass, NetWorthDashboard, NetWorthYear } from "@/lib/net-worth-stats";
import { CLASS_META } from "./classes";
import { MoneyCity } from "./MoneyCity";
import { TabLink } from "./TabLink";

const money = (n: number) => formatMoney("IN", n);
/** "+₹4.2 L" / "−₹80K" */
export const signed = (n: number) => `${n >= 0 ? "+" : "−"}${compactInr(Math.abs(n))}`;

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

/** Stacked bar of every kind of savings, with a legend. */
export function ShareStrip({ classes }: { classes: NetWorthClass[] }) {
  return (
    <div>
      <div className="nw-stack" role="img" aria-label={classes.map((c) => `${CLASS_META[c.id].label} ${c.sharePct.toFixed(0)}%`).join(", ")}>
        {classes.map((c, i) => (
          <span key={c.id} style={{ width: `${c.sharePct}%`, background: CLASS_META[c.id].color, animationDelay: `${i * 90}ms` }} />
        ))}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted">
        {classes.map((c) => (
          <span key={c.id} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: CLASS_META[c.id].color }} />
            {CLASS_META[c.id].label}
            <b className="text-text">{c.sharePct.toFixed(1)}%</b>
          </span>
        ))}
      </div>
    </div>
  );
}

/** "Up ₹4.2 L since Nov": how much of the move was new money vs the markets. */
function MoveBlock({ title, since, total, market, pct }: { title: string; since: string; total: number; market: number; pct: number | null }) {
  const added = total - market;
  const scale = Math.abs(added) + Math.abs(market) || 1;
  const up = total >= 0;
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">{title}</div>
      <div className={`mt-1.5 flex flex-wrap items-baseline gap-x-2 text-2xl font-semibold tabular-nums ${up ? "text-pos" : "text-neg"}`}>
        <span>{up ? "▲" : "▼"} {compactInr(Math.abs(total))}</span>
        {pct !== null && <span className="text-sm font-medium">({formatPct(pct)})</span>}
      </div>
      <div className="mt-0.5 text-xs text-muted">since {since}</div>
      <div className="nw-split mt-3" aria-hidden="true">
        <span style={{ width: `${(Math.abs(added) / scale) * 100}%`, background: "var(--color-gold)" }} />
        <span style={{ width: `${(Math.abs(market) / scale) * 100}%`, background: market >= 0 ? "var(--color-pos)" : "var(--color-neg)", animationDelay: "120ms" }} />
      </div>
      <dl className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
        <div>
          <dt className="flex items-center gap-1.5 text-muted">
            <span className="h-2 w-2 rounded-full bg-gold" /> {added >= 0 ? "You put in" : "You took out"}
          </dt>
          <dd className="mt-0.5 text-sm font-semibold tabular-nums">{compactInr(Math.abs(added))}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5 text-muted">
            <span className={`h-2 w-2 rounded-full ${market >= 0 ? "bg-pos" : "bg-neg"}`} /> {market >= 0 ? "Markets added" : "Markets took"}
          </dt>
          <dd className={`mt-0.5 text-sm font-semibold tabular-nums ${market >= 0 ? "text-pos" : "text-neg"}`}>{compactInr(Math.abs(market))}</dd>
        </div>
      </dl>
    </div>
  );
}

function Teaser({ tab, eyebrow, title, body, emoji }: { tab: "breakdown" | "growth"; eyebrow: string; title: string; body: string; emoji: string }) {
  return (
    <TabLink tab={tab} className="mj-wealth-card mj-card-hover nps-rule-card group flex min-w-0 items-center gap-3 rounded-2xl border p-4 text-left">
      <span className="nps-rule-icon grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-gold-border bg-gold-wash text-2xl" aria-hidden="true">
        {emoji}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-semibold uppercase tracking-[0.22em] text-gold-light">{eyebrow}</span>
        <span className="mt-0.5 block truncate text-lg font-semibold tabular-nums">{title}</span>
        <span className="block truncate text-xs text-muted">{body}</span>
      </span>
      <span className="text-muted transition-transform group-hover:translate-x-1" aria-hidden="true">
        →
      </span>
    </TabLink>
  );
}

/** Overview tab: the headline total, the money city, what changed, and a peek into the other two tabs. */
export function NwOverview({
  dashboard: d,
  classes,
  years,
  monthlySip,
}: {
  dashboard: NetWorthDashboard;
  classes: NetWorthClass[];
  years: NetWorthYear[];
  monthlySip: number;
}) {
  if (d.latestMonth === null) return null;
  const gainUp = d.gainAbs >= 0;
  const holdings = classes.reduce((s, c) => s + c.members.length, 0);
  const biggest = classes[0];
  const mover = classes
    .filter((c) => c.month && c.month.value !== 0)
    .sort((a, b) => Math.abs(b.month!.value) - Math.abs(a.month!.value))[0];
  // Best year = the most the markets added (not the biggest % jump, which early years win just from new money going in).
  const bestYear = [...years].filter((y) => y.changePct !== null && y.market > 0).sort((a, b) => b.market - a.market)[0];

  return (
    <>
      <section className="mj-wealth-card relative overflow-hidden rounded-2xl border p-5 sm:p-6" aria-label="Net worth overview">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
          <div className="flex min-w-0 flex-col gap-5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Family net worth today</div>
                <span className="text-xs text-muted">As of {monthLabel(d.latestMonth)}</span>
              </div>
              <div className="mt-2 truncate text-[42px] font-semibold leading-none tabular-nums sm:text-[52px]" title={money(d.currentValue)}>
                <CountUp value={d.currentValue} format="IN" />
              </div>
              <p className="mt-2 text-sm text-muted">
                Everything the family has saved and invested, added up: {classes.map((c) => CLASS_META[c.id].short).join(" · ")}.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {d.xirrPct !== null && (
                  <Chip variant={d.xirrPct >= 12 ? "green" : d.xirrPct >= 8 ? "amber" : "red"}>{formatPct(d.xirrPct)} a year (XIRR)</Chip>
                )}
                {d.gainPct !== null && <Chip variant={gainUp ? "green" : "red"}>{formatPct(d.gainPct)} on money in</Chip>}
                {monthlySip > 0 && <Chip variant="gold">{compactInr(monthlySip)}/mo going in</Chip>}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Money put in" value={money(d.totalInvested)} hint="Net of withdrawals" />
              <Stat label="Markets added" value={money(d.gainAbs)} tone={gainUp ? "pos" : "neg"} hint={`${formatPct(d.gainPct)} on top of it`} />
              <Stat label="Could pay you" value={`${compactInr(d.safeSwpMonthly)}/mo`} hint="4% rule, see Growth" />
              <Stat label="Counted" value={`${holdings} holding${holdings === 1 ? "" : "s"}`} hint={`${classes.length} kind${classes.length === 1 ? "" : "s"} of savings`} />
            </div>

            <ShareStrip classes={classes} />
          </div>

          <div className="mx-auto w-full max-w-[260px] sm:max-w-[320px] lg:max-w-none">
            <MoneyCity
              glow={(d.xirrPct ?? 0) / 16}
              buildings={classes.map((c) => ({
                key: c.id,
                color: CLASS_META[c.id].color,
                emoji: CLASS_META[c.id].emoji,
                sharePct: c.sharePct,
                litShare: c.currentValue > 0 ? Math.max(0, c.gainAbs) / c.currentValue : 0,
              }))}
            />
            <div className="mt-2 text-center">
              <div className="font-serif text-base font-semibold text-gold-light">Your money city</div>
              <p className="mt-1 text-[11px] text-muted">
                One building per kind of savings. Taller means a bigger share; lit windows show how much of it the markets grew. The moon glows brighter as yearly returns rise.
              </p>
            </div>
          </div>
        </div>
      </section>

      {(d.vsLastMonth || d.vsLastYear) && (
        <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="What changed">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">What changed</h2>
            <span className="text-xs text-muted">Every move split into money you put in and what the markets did</span>
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:divide-x sm:divide-border">
            {d.vsLastMonth && d.gainVsLastMonth && (
              <MoveBlock
                title="This month"
                since={monthLabel(shiftMonth(d.latestMonth, -1))}
                total={d.vsLastMonth.valueChangeAbs}
                market={d.gainVsLastMonth.valueChangeAbs}
                pct={d.vsLastMonth.valueChangePct}
              />
            )}
            {d.vsLastYear && d.gainVsLastYear && (
              <div className="sm:pl-6">
                <MoveBlock
                  title="Last 12 months"
                  since={monthLabel(shiftMonth(d.latestMonth, -12))}
                  total={d.vsLastYear.valueChangeAbs}
                  market={d.gainVsLastYear.valueChangeAbs}
                  pct={d.vsLastYear.valueChangePct}
                />
              </div>
            )}
          </div>
          {mover && (
            <p className="mt-4 rounded-xl border border-border bg-panel-alt/70 px-3 py-2 text-xs text-muted">
              <span aria-hidden="true">{CLASS_META[mover.id].emoji}</span> Biggest mover this month:{" "}
              <b className="text-text">{CLASS_META[mover.id].label}</b>{" "}
              <b className={`whitespace-nowrap ${mover.month!.value >= 0 ? "text-pos" : "text-neg"}`}>{signed(mover.month!.value)}</b>
              {mover.month!.market !== 0 && <> ({signed(mover.month!.market)} from markets)</>}
            </p>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {biggest && (
          <Teaser
            tab="breakdown"
            eyebrow="Biggest piece"
            emoji={CLASS_META[biggest.id].emoji}
            title={`${CLASS_META[biggest.id].label} · ${biggest.sharePct.toFixed(0)}%`}
            body={`See all ${holdings} holdings, explained`}
          />
        )}
        <Teaser
          tab="growth"
          eyebrow={bestYear ? "Best market year" : "How it grew"}
          emoji="🚀"
          title={bestYear ? `${bestYear.year}: ${signed(bestYear.market)}` : `${years.length} year${years.length === 1 ? "" : "s"} tracked`}
          body={bestYear ? `Added by the markets that year · ${years.length} years tracked` : "Value vs money put in, year by year"}
        />
        <Teaser tab="growth" eyebrow="Could pay you" emoji="🏖️" title={`${compactInr(d.safeSwpMonthly)}/mo`} body="Safe 4% rule, and your goal tracker" />
      </div>
    </>
  );
}
