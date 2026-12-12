import Link from "next/link";
import type { CSSProperties } from "react";
import { compactInr } from "@/lib/format-compact-inr";
import { formatMoney, formatPct } from "@/lib/format-money";
import type { NetWorthClass } from "@/lib/net-worth-stats";
import { CLASS_META, memberShade } from "./classes";
import { ShareStrip, signed } from "./NwOverview";

const money = (n: number) => formatMoney("IN", n);

function Trend({ values, color }: { values: number[]; color: string }) {
  const v = values.slice(-36);
  if (v.length < 2) return null;
  const w = 120;
  const h = 34;
  const min = Math.min(...v);
  const span = Math.max(...v) - min || 1;
  const d = v.map((y, i) => `${i ? "L" : "M"}${((i / (v.length - 1)) * w).toFixed(1)} ${(h - 3 - ((y - min) / span) * (h - 6)).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-[34px] w-[120px]" preserveAspectRatio="none" aria-hidden="true">
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" pathLength={1} className="mj-spark-line" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Fact({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="min-w-0" title={hint}>
      <div className="text-[11px] text-muted">{label}</div>
      <div className="mt-0.5 truncate text-sm font-semibold tabular-nums">{children}</div>
    </div>
  );
}

function ClassCard({ c, index, usdRate, thisYear }: { c: NetWorthClass; index: number; usdRate: number | null; thisYear: number }) {
  const meta = CLASS_META[c.id];
  const many = c.members.length > 1;
  let what = meta.what;
  if (c.id === "zerodha_in" || c.id === "zerodha_us") what = what.replace("1 January", `1 January ${thisYear}`);
  return (
    <article
      className="mj-wealth-card nw-class nw-card-in flex min-w-0 flex-col gap-4 rounded-2xl border p-5"
      style={{ "--nw-color": meta.color, animationDelay: `${index * 70}ms` } as CSSProperties}
      aria-label={meta.label}
    >
      <header className="flex items-start gap-3">
        <span className="nw-badge" aria-hidden="true">
          {meta.emoji}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <h3 className="truncate text-base font-semibold">{meta.label}</h3>
            <span className="text-xl font-semibold tabular-nums" title={money(c.currentValue)}>
              {compactInr(c.currentValue)}
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-3 text-xs text-muted">
            <span>
              <b className="text-text">{c.sharePct.toFixed(1)}%</b> of net worth
            </span>
            <Trend values={c.trend} color={meta.color} />
          </div>
        </div>
      </header>

      <p className="text-xs leading-relaxed text-muted">
        {what}
        {c.id === "zerodha_us" && usdRate !== null && (
          <span data-privacy-skip>
            {" "}
            Rate used: <b className="text-text">₹{usdRate.toFixed(2)}</b> per $1.
          </span>
        )}
      </p>

      <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-panel-alt/70 p-3 sm:grid-cols-4">
        <Fact label="Money put in">{compactInr(c.invested)}</Fact>
        <Fact label="Markets added">
          <span className={c.gainAbs >= 0 ? "text-pos" : "text-neg"}>{signed(c.gainAbs)}</span>{" "}
          <span className="text-[11px] font-medium text-muted">{formatPct(c.gainPct)}</span>
        </Fact>
        <Fact label="A year (XIRR)" hint={c.xirrPct === null ? "Not worked out here: this one is counted once a year or by its own rules, not month by month" : "Yearly return, allowing for when money went in and out"}>
          {c.xirrPct === null ? <span className="text-muted">not tracked</span> : <span className={c.xirrPct >= 0 ? "text-pos" : "text-neg"}>{formatPct(c.xirrPct)}</span>}
        </Fact>
        <Fact label="This month">
          {c.month === null ? <span className="text-muted">—</span> : c.month.value === 0 ? <span className="text-muted">no change</span> : <span className={c.month.value >= 0 ? "text-pos" : "text-neg"}>{signed(c.month.value)}</span>}
        </Fact>
      </div>

      {many && (
        <ul className="flex flex-col gap-2.5">
          {c.members.map((m, i) => {
            const share = c.currentValue > 0 ? (m.currentValue / c.currentValue) * 100 : 0;
            return (
              <li key={m.href}>
                <Link href={m.href} className="group block rounded-lg px-1 py-0.5 hover:bg-panel-alt">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate font-medium group-hover:text-gold-light">{m.name}</span>
                    <span className="shrink-0 text-xs text-muted">
                      <b className="text-text tabular-nums">{compactInr(m.currentValue)}</b> · {share.toFixed(0)}%
                      {m.xirrPct !== null && <> · {formatPct(m.xirrPct)} a year</>}
                    </span>
                  </div>
                  <div className="mf-bar mt-1.5 !h-1.5">
                    <span style={{ width: `${share}%`, background: memberShade(meta.color, i), animationDelay: `${i * 100}ms` }} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <Link href={many ? meta.href : c.members[0].href} className="mt-auto self-start text-xs font-semibold text-gold-light hover:underline">
        {meta.open} →
      </Link>
    </article>
  );
}

/** "Where it sits" tab: every kind of savings explained, then every holding in one table. */
export function NwBreakdown({ classes, usd, thisYear }: { classes: NetWorthClass[]; usd: { rate: number | null; leftOut: boolean }; thisYear: number }) {
  const rows = classes.flatMap((c) => c.members.map((m) => ({ ...m, cls: c })));
  const total = classes.reduce((s, c) => s + c.currentValue, 0);
  return (
    <>
      <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Share of net worth">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Where your money sits</h2>
          <span className="text-xs text-muted">Biggest first · tap any card to open its page</span>
        </div>
        <ShareStrip classes={classes} />
      </section>

      {usd.leftOut && (
        <div className="rounded-2xl border border-warn-border bg-warn-wash px-4 py-3 text-sm text-warn" role="status">
          🗽 Zerodha US is left out of the total right now: the live dollar rate isn&apos;t available, and we never guess one. It comes back as soon as the rate does.
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {classes.map((c, i) => (
          <ClassCard key={c.id} c={c} index={i} usdRate={usd.rate} thisYear={thisYear} />
        ))}
      </div>

      <section className="mj-wealth-card overflow-hidden rounded-2xl border" aria-label="Every holding">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-5">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Every holding</h2>
          <span className="text-xs text-muted">Exact figures</span>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted">
                <th scope="col" className="whitespace-nowrap px-4 py-2.5 text-left font-semibold">Holding</th>
                <th scope="col" className="whitespace-nowrap px-4 py-2.5 text-right font-semibold">Value today</th>
                <th scope="col" className="whitespace-nowrap px-4 py-2.5 text-right font-semibold">Share</th>
                <th scope="col" className="whitespace-nowrap px-4 py-2.5 text-right font-semibold">Money put in</th>
                <th scope="col" className="whitespace-nowrap px-4 py-2.5 text-right font-semibold">Markets added</th>
                <th scope="col" className="whitespace-nowrap px-4 py-2.5 text-right font-semibold" title="Yearly return, allowing for when money went in and out">
                  A year (XIRR)
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-2.5 text-right font-semibold">This month</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.href} className="border-b border-border/60 last:border-0">
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <Link href={r.href} className="inline-flex items-center gap-2 font-medium hover:text-gold-light hover:underline">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: CLASS_META[r.cls.id].color }} />
                      {r.name}
                    </Link>
                    <span className="ml-1.5 text-xs text-muted">{CLASS_META[r.cls.id].short === r.name ? "" : CLASS_META[r.cls.id].short}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">{money(r.currentValue)}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums text-muted">{total > 0 ? ((r.currentValue / total) * 100).toFixed(1) : "0"}%</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">{money(r.invested)}</td>
                  <td className={`whitespace-nowrap px-4 py-2.5 text-right tabular-nums ${r.gainAbs >= 0 ? "text-pos" : "text-neg"}`}>
                    {money(r.gainAbs)} <span className="text-xs">({formatPct(r.gainPct)})</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">
                    {r.xirrPct === null ? <span className="text-muted">—</span> : <span className={r.xirrPct >= 0 ? "text-pos" : "text-neg"}>{formatPct(r.xirrPct)}</span>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">
                    {r.month === null || r.month.value === 0 ? <span className="text-muted">—</span> : <span className={r.month.value >= 0 ? "text-pos" : "text-neg"}>{signed(r.month.value)}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
