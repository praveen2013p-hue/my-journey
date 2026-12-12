"use client";

import { useMemo } from "react";
import type { NpsEntryRow } from "@/lib/db/schema-types";
import { compactInr } from "@/lib/format-compact-inr";
import { inTodaysMoney } from "@/lib/nps-withdrawal";
import { MoneyTree } from "./Cartoons";
import { useNpsPlan } from "./plan-settings";
import { usePlanMath, type PlanBase } from "./use-plan-math";

const MILESTONES = [10e5, 25e5, 50e5, 1e7, 2e7, 5e7, 1e8];

export const inputCls = "h-10 w-full rounded-lg border border-border-strong bg-field px-2.5 text-sm tabular-nums text-text";

/** Growth tab: "if you keep going" - today's corpus run forward to your exit age, with milestones. */
export function GrowthProjection({ base, entries }: { base: PlanBase; entries: NpsEntryRow[] }) {
  const { plan, setPlan } = useNpsPlan();
  const m = usePlanMath(base, plan, entries);
  const pts = m.projection.points;

  const milestones = useMemo(() => {
    const out: Array<{ amount: number; age: number | null; year: number }> = [];
    for (const target of MILESTONES) {
      if (base.currentValue >= target) continue;
      const hit = pts.find((p) => p.value >= target);
      if (hit) out.push({ amount: target, age: hit.age, year: hit.year });
    }
    return out.slice(0, 4);
  }, [pts, base.currentValue]);

  const W = 600;
  const H = 180;
  const maxV = Math.max(...pts.map((p) => p.value), 1);
  const n = Math.max(1, pts.length - 1);
  const xy = (i: number, v: number) => `${(i / n) * W},${H - (v / maxV) * (H - 12)}`;
  const line = pts.map((p, i) => xy(i, p.value)).join(" ");
  const putLine = pts.map((p, i) => xy(i, p.putIn)).join(" ");
  const growth = m.projection.finalValue - m.projection.finalPutIn;
  const real = inTodaysMoney(m.projection.finalValue, plan.inflationPct, m.yearsToExit);

  return (
    <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="NPS projection">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)]">
        <div className="flex flex-col gap-4">
          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">If you keep going</h2>
            <p className="mt-1 text-xs text-muted">Today&apos;s NPS grown to your exit age. An estimate: markets don&apos;t move in a straight line.</p>
          </div>
          <div className="mx-auto w-full max-w-[240px]">
            <MoneyTree progress={base.currentValue / Math.max(1, m.projection.finalValue)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-muted">
              Monthly ₹
              <input
                className={`nps-money-input mt-1 ${inputCls}`}
                type="number"
                inputMode="decimal"
                min="0"
                value={plan.monthly ?? Math.round(base.latestSip)}
                onChange={(e) => setPlan({ monthly: e.target.value === "" ? null : Number(e.target.value) })}
              />
            </label>
            <label className="text-xs text-muted">
              Yearly raise %
              <input className={`mt-1 ${inputCls}`} type="number" inputMode="decimal" step="1" value={plan.stepUpPct} onChange={(e) => setPlan({ stepUpPct: Number(e.target.value) || 0 })} />
            </label>
            <label className="text-xs text-muted">
              Return % a year
              <input className={`mt-1 ${inputCls}`} type="number" inputMode="decimal" step="0.5" value={plan.returnPct} onChange={(e) => setPlan({ returnPct: Number(e.target.value) || 0 })} />
            </label>
            <label className="text-xs text-muted">
              Exit age
              <input className={`mt-1 ${inputCls}`} type="number" inputMode="numeric" min="40" max="85" value={plan.exitAge} onChange={(e) => setPlan({ exitAge: Math.min(85, Math.max(18, Number(e.target.value) || 60)) })} />
            </label>
          </div>
          {!m.birthKnown && (
            <p className="rounded-lg bg-warn-wash px-3 py-2 text-xs text-warn">🟡 Assuming you are {m.ageNow} today. Set your birth month in the Planner tab for exact years.</p>
          )}
        </div>

        <div className="min-w-0">
          <dl className="grid grid-cols-3 gap-3">
            <div className="min-w-0">
              <dt className="text-xs text-muted">NPS at {m.exitAge}</dt>
              <dd className="mt-0.5 truncate text-2xl font-semibold tabular-nums">{compactInr(m.projection.finalValue)}</dd>
              <dd className="truncate text-[11px] text-muted">≈ {compactInr(real)} in today&apos;s money</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted">You put in</dt>
              <dd className="mt-0.5 truncate text-2xl font-semibold tabular-nums">{compactInr(m.projection.finalPutIn)}</dd>
              <dd className="truncate text-[11px] text-muted">today&apos;s value + new money</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-muted">Growth</dt>
              <dd className="mt-0.5 truncate text-2xl font-semibold tabular-nums text-pos">{compactInr(growth)}</dd>
              <dd className="truncate text-[11px] text-muted">in {m.yearsToExit} years</dd>
            </div>
          </dl>

          <svg viewBox={`0 0 ${W} ${H}`} className="mt-4 h-[180px] w-full" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="nps-proj" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-grow)" stopOpacity="0.45" />
                <stop offset="100%" stopColor="var(--chart-grow)" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <polygon className="nps-grow-in" points={`0,${H} ${line} ${W},${H}`} fill="url(#nps-proj)" />
            <polyline points={line} fill="none" stroke="var(--chart-grow)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
            <polyline points={putLine} fill="none" stroke="var(--color-muted)" strokeWidth="1.2" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
            {milestones.map((ms) => {
              const x = (ms.year / Math.max(1, m.yearsToExit)) * W;
              return <line key={ms.amount} x1={x} x2={x} y1={0} y2={H} stroke="var(--color-gold)" strokeOpacity="0.5" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />;
            })}
          </svg>
          <div className="mt-1 flex justify-between text-[11px] text-muted">
            <span>Age {m.ageNow}</span>
            <span>Age {m.exitAge}</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
            <span className="flex items-center gap-1.5"><span className="h-2 w-4 rounded-sm bg-[var(--chart-grow)]" /> NPS value</span>
            <span className="flex items-center gap-1.5"><span className="w-4 border-t border-dashed border-muted" /> Money put in only</span>
            <span className="flex items-center gap-1.5"><span className="h-3 border-l border-dashed border-gold" /> Milestone</span>
          </div>

          {milestones.length > 0 && (
            <ol className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {milestones.map((ms) => (
                <li key={ms.amount} className="rounded-xl border border-border bg-panel-alt p-2.5 text-center">
                  <div className="text-base font-semibold tabular-nums text-gold-light">{compactInr(ms.amount)}</div>
                  <div className="text-[11px] text-muted">at age {ms.age} · {ms.year === 0 ? "now" : `in ${ms.year} yr`}</div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
}
