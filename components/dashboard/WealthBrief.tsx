import Link from "next/link";
import { CountUp } from "@/components/CountUp";
import type { NetWorthView } from "@/lib/net-worth-stats";
import type { AgendaItem } from "@/lib/personal-space/agenda";
import { relativeDays } from "@/lib/personal-space/agenda";
import { compactInr } from "@/lib/format-compact-inr";
import { formatPct } from "@/lib/format-money";

const SHARE_COLORS = ["#c9a24a", "#5b8dbe", "#3dbe7a", "#b5527a", "#c46a2b", "#7a5cc8"];
const AGENDA_ICONS: Record<string, string> = {
  travel: "✈︎",
  wishlist: "🎁",
  dream: "🌠",
  things_to_experience: "🎟",
  financial_plan: "₹",
  next_action: "☑︎",
};

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const w = 320;
  const h = 84;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 6 - ((v - min) / span) * (h - 12)]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const area = `${line} L${w} ${h} L0 ${h} Z`;
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-[84px] w-full" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="mj-spark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(201,162,74,0.45)" />
          <stop offset="100%" stopColor="rgba(201,162,74,0)" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#mj-spark)" className="mj-spark-area" />
      <path d={line} fill="none" stroke="var(--color-gold)" strokeWidth="2" className="mj-spark-line" pathLength={1} />
      <circle cx={lx} cy={ly} r="4" fill="var(--color-gold-hover)" className="mj-spark-dot" />
    </svg>
  );
}

/**
 * Top of the Dashboard: the family's money in one glance (net worth,
 * month change, 3-year trend, who holds what) beside what's coming up in
 * Personal Space. Read-only; every figure links to its own page.
 */
export function WealthBrief({ view, agenda }: { view: NetWorthView; agenda: AgendaItem[] }) {
  const d = view.dashboard;
  const hasWealth = d.latestMonth != null && d.currentValue > 0;
  const series = view.chartPoints.slice(-36).map((p) => p.value);
  const total = view.breakdown.reduce((s, b) => s + Math.max(0, b.currentValue), 0);
  const month = d.vsLastMonth;
  const next = agenda.filter((a) => a.days >= 0).slice(0, 4);
  const overdue = agenda.filter((a) => a.days < 0).length;

  return (
    <section className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <Link href="/net-worth" className="mj-brief group relative overflow-hidden rounded-2xl border p-6 sm:p-7">
        <span aria-hidden="true" className="mj-brief-glow" />
        <p className="relative text-[11px] font-semibold uppercase tracking-[0.28em] text-gold-light">Family net worth</p>
        {hasWealth ? (
          <div className="relative mt-2 grid grid-cols-1 items-end gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="min-w-0">
              <CountUp value={d.currentValue} format="IN" className="block truncate font-serif text-[44px] font-semibold leading-none tabular-nums sm:text-[52px]" />
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                {month && (
                  <span
                    className={`rounded-full border px-2.5 py-1 font-semibold ${month.valueChangeAbs >= 0 ? "border-pos-border bg-pos-wash text-pos" : "border-neg-border bg-neg-wash text-neg"}`}
                  >
                    {month.valueChangeAbs >= 0 ? "▲" : "▼"} {compactInr(Math.abs(month.valueChangeAbs))} this month
                  </span>
                )}
                {d.xirrPct != null && (
                  <span className="rounded-full border border-border-strong px-2.5 py-1 text-muted">
                    <b className="text-text">{formatPct(d.xirrPct)}</b> XIRR
                  </span>
                )}
                <span className="rounded-full border border-border-strong px-2.5 py-1 text-muted">
                  Gain <b className={d.gainAbs >= 0 ? "text-pos" : "text-neg"}>{compactInr(d.gainAbs)}</b>
                </span>
              </div>
            </div>
            <Sparkline values={series} />
          </div>
        ) : (
          <p className="relative mt-3 text-sm text-muted">Add a month in Mutual Funds or NPS and your family&apos;s net worth shows here.</p>
        )}
        {hasWealth && total > 0 && (
          <div className="relative mt-6">
            <div className="flex h-2 overflow-hidden rounded-full bg-panel-alt">
              {view.breakdown.map((b, i) =>
                b.currentValue > 0 ? (
                  <span key={b.name} className="mj-mix-seg h-full" style={{ width: `${(b.currentValue / total) * 100}%`, background: SHARE_COLORS[i % SHARE_COLORS.length] }} />
                ) : null,
              )}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-muted">
              {view.breakdown.map((b, i) => (
                <span key={b.name} className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ background: SHARE_COLORS[i % SHARE_COLORS.length] }} />
                  {b.name}
                  {b.kind === "mutual_fund" ? " MF" : ""} <b className="text-text">{compactInr(b.currentValue)}</b>
                </span>
              ))}
            </div>
          </div>
        )}
        <span className="relative mt-4 inline-block text-xs text-muted group-hover:text-gold-light">Open Net Worth →</span>
      </Link>

      <Link href="/personal-space" className="mj-wealth-card group flex flex-col rounded-2xl border p-6">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-gold-light">Coming up</p>
          {overdue > 0 && <span className="text-xs font-semibold text-neg">⚠ {overdue} overdue</span>}
        </div>
        {next.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Nothing dated in Personal Space yet.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2.5">
            {next.map((a) => (
              <li key={a.id} className="flex items-center gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold-wash text-sm text-gold-light">
                  {AGENDA_ICONS[a.category] ?? "•"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{a.title}</span>
                  <span className="block truncate text-xs text-muted">{a.what}</span>
                </span>
                <span className={`shrink-0 text-xs font-semibold ${a.days <= 7 ? "text-warn" : "text-pos"}`}>{relativeDays(a.days)}</span>
              </li>
            ))}
          </ul>
        )}
        <span className="mt-auto pt-4 text-xs text-muted group-hover:text-gold-light">Open Personal Space →</span>
      </Link>
    </section>
  );
}
