"use client";

import { useMemo, useState } from "react";
import { compactInr } from "@/lib/format-compact-inr";
import { formatMoney } from "@/lib/format-money";
import { projectPf, type PfState } from "@/lib/provident-fund";
import { PF_COLORS } from "./colors";

const money = (n: number) => formatMoney("IN", n);
const input = "h-10 w-full rounded-lg border border-border-strong bg-field px-2.5 text-sm tabular-nums text-text";

/** "If you keep going": the same EPFO maths run forward, with a yearly raise. */
export function Projection({
  state,
  from,
  monthly,
  rate,
}: {
  state: PfState;
  from: string;
  monthly: { employee: number; employer: number };
  rate: number;
}) {
  const [years, setYears] = useState(15);
  const [hike, setHike] = useState("7");
  const [rateText, setRateText] = useState(String(rate));
  const [mEmp, setMEmp] = useState(String(Math.round(monthly.employee)));
  const [mEr, setMEr] = useState(String(Math.round(monthly.employer)));

  const p = useMemo(
    () => projectPf(state, from, { employee: Number(mEmp) || 0, employer: Number(mEr) || 0 }, Number(rateText) || 0, years, Number(hike) || 0),
    [state, from, mEmp, mEr, rateText, years, hike],
  );

  // First year whose interest beats what goes in that year.
  const crossover = useMemo(() => {
    for (let i = 1; i < p.points.length; i++) {
      const dv = p.points[i].value - p.points[i - 1].value;
      const dp = p.points[i].putIn - p.points[i - 1].putIn;
      if (dp > 0 && dv - dp > dp) return Number(p.points[i].month.slice(0, 4));
    }
    return null;
  }, [p]);

  const W = 560, H = 150;
  const maxV = Math.max(...p.points.map((x) => x.value), 1);
  const xy = (i: number, v: number) => [(i / Math.max(1, p.points.length - 1)) * W, H - (v / maxV) * (H - 10)] as const;
  const area = p.points.map((pt, i) => xy(i, pt.value).join(",")).join(" ");
  const start = p.points[0]?.value ?? 0;
  const putLine = p.points.map((pt, i) => xy(i, start + pt.putIn).join(",")).join(" ");
  const endYear = Number(p.points[p.points.length - 1]?.month.slice(0, 4));

  return (
    <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="PF projection">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">If you keep going</h2>
        <span className="text-xs text-muted">Same EPFO maths, run forward</span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="text-xs text-muted">
          You / month ₹
          <input className={`mt-1 ${input}`} type="number" inputMode="decimal" min="0" value={mEmp} onChange={(e) => setMEmp(e.target.value)} />
        </label>
        <label className="text-xs text-muted">
          Company / month ₹
          <input className={`mt-1 ${input}`} type="number" inputMode="decimal" min="0" value={mEr} onChange={(e) => setMEr(e.target.value)} />
        </label>
        <label className="text-xs text-muted">
          Yearly raise %
          <input className={`mt-1 ${input}`} type="number" inputMode="decimal" step="0.5" value={hike} onChange={(e) => setHike(e.target.value)} />
        </label>
        <label className="text-xs text-muted">
          Interest %
          <input className={`mt-1 ${input}`} type="number" inputMode="decimal" step="0.05" value={rateText} onChange={(e) => setRateText(e.target.value)} />
        </label>
      </div>
      <label className="mt-4 block text-xs text-muted">
        <span className="flex justify-between">
          <span>Years ahead</span>
          <b className="text-text">{years} years · to {endYear}</b>
        </span>
        <input type="range" min="1" max="35" value={years} onChange={(e) => setYears(Number(e.target.value))} className="mt-2 w-full accent-[#c9a24a]" />
      </label>

      <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 h-[150px] w-full" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="pf-proj" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#c9a24a" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#c9a24a" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <polygon points={`0,${H} ${area} ${W},${H}`} fill="url(#pf-proj)" />
        <polyline points={area} fill="none" stroke="#c9a24a" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <polyline points={putLine} fill="none" stroke="#a3a39e" strokeWidth="1" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-1 flex flex-wrap gap-x-4 text-[11px] text-muted">
        <span className="flex items-center gap-1.5"><span className="h-2 w-4 rounded-sm bg-gold" /> PF balance</span>
        <span className="flex items-center gap-1.5"><span className="w-4 border-t border-dashed border-muted" /> Today&apos;s balance + new money only</span>
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-4">
        <div className="min-w-0">
          <dt className="text-xs text-muted">PF by {endYear}</dt>
          <dd className="mt-0.5 truncate text-lg font-semibold tabular-nums" title={money(p.finalValue)}>{compactInr(p.finalValue)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="flex items-center gap-1.5 text-xs text-muted"><span className="h-2 w-2 rounded-full" style={{ background: PF_COLORS.employee }} /> New money in</dt>
          <dd className="mt-0.5 truncate text-lg font-semibold tabular-nums">{compactInr(p.finalPutIn)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="flex items-center gap-1.5 text-xs text-muted"><span className="h-2 w-2 rounded-full" style={{ background: PF_COLORS.interest }} /> Interest</dt>
          <dd className="mt-0.5 truncate text-lg font-semibold tabular-nums text-pos">{compactInr(p.finalInterest)}</dd>
        </div>
      </dl>
      {crossover && (
        <p className="mt-3 rounded-lg bg-pos-wash px-3 py-2 text-xs text-pos">
          🟢 From about {crossover}, the interest each year is bigger than what you and the company put in together.
        </p>
      )}
    </section>
  );
}
