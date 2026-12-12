"use client";

import { useMemo } from "react";
import type { NpsEntryRow } from "@/lib/db/schema-types";
import { compactInr } from "@/lib/format-compact-inr";
import { formatMoney } from "@/lib/format-money";
import { inTodaysMoney, SECTOR_LABEL, TAX_FREE_LUMP_PCT, type NpsSector } from "@/lib/nps-withdrawal";
import { JarsScene } from "./Cartoons";
import { inputCls } from "./GrowthProjection";
import { useNpsPlan } from "./plan-settings";
import { computePlan, usePlanMath, type PlanBase } from "./use-plan-math";

const money = (n: number) => formatMoney("IN", n);

function Row({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "pos" | "neg" | "warn" }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-row-border py-2 first:border-t-0">
      <div className="min-w-0">
        <div className="text-sm">{label}</div>
        {hint && <div className="text-[11px] text-muted">{hint}</div>}
      </div>
      <div className={`shrink-0 text-right font-semibold tabular-nums ${tone === "pos" ? "text-pos" : tone === "neg" ? "text-neg" : tone === "warn" ? "text-warn" : ""}`}>{value}</div>
    </div>
  );
}

/** Planner tab: "what if I leave NPS at age X" - corpus, cash, tax and monthly pension. */
export function WithdrawalPlanner({ base, entries }: { base: PlanBase; entries: NpsEntryRow[] }) {
  const { plan, setPlan } = useNpsPlan();
  const m = usePlanMath(base, plan, entries);
  const s = m.split;
  const pensionPct = s.corpus > 0 ? (s.annuity / s.corpus) * 100 : 0;

  const compare = useMemo(() => {
    const ages = Array.from(new Set([m.ageNow, 45, 50, 55, 60, 65, 70].filter((a) => a >= m.ageNow))).sort((a, b) => a - b);
    return ages.map((age) => ({ age, r: computePlan(base, plan, entries, age) }));
  }, [base, plan, entries, m.ageNow]);

  const realPension = inTodaysMoney(s.monthlyPension, plan.inflationPct, m.yearsToExit);

  return (
    <>
      <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Withdrawal planner">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">What if I leave NPS at…</h2>
          <span className="text-xs text-muted">Estimates from your own assumptions, not a quote</span>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-4">
            <label className="block text-xs text-muted">
              <span className="flex items-baseline justify-between">
                <span>Exit age</span>
                <b className="text-2xl font-semibold tabular-nums text-text">{m.exitAge}</b>
              </span>
              <input
                type="range"
                min={Math.max(18, Math.min(m.ageNow, 85))}
                max={85}
                value={m.exitAge}
                onChange={(e) => setPlan({ exitAge: Number(e.target.value) })}
                className="nps-range mt-2"
                aria-label="Exit age"
              />
              <span className="flex justify-between text-[11px]">
                <span>Now ({m.ageNow})</span>
                <span>60</span>
                <span>85</span>
              </span>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-muted">
                Born (month)
                <input className={`mt-1 ${inputCls}`} type="month" value={plan.birthMonth} onChange={(e) => setPlan({ birthMonth: e.target.value })} />
              </label>
              <label className="text-xs text-muted">
                Account type
                <select className={`mt-1 ${inputCls}`} value={plan.sector} onChange={(e) => setPlan({ sector: e.target.value as NpsSector })}>
                  {(Object.keys(SECTOR_LABEL) as NpsSector[]).map((k) => (
                    <option key={k} value={k}>
                      {SECTOR_LABEL[k]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-muted">
                Annuity rate % a year
                <input className={`mt-1 ${inputCls}`} type="number" inputMode="decimal" step="0.1" value={plan.annuityRatePct} onChange={(e) => setPlan({ annuityRatePct: Number(e.target.value) || 0 })} />
              </label>
              <label className="text-xs text-muted">
                Your tax slab %
                <select className={`mt-1 ${inputCls}`} value={plan.slabPct} onChange={(e) => setPlan({ slabPct: Number(e.target.value) })}>
                  {[0, 5, 10, 15, 20, 25, 30].map((v) => (
                    <option key={v} value={v}>
                      {v}%
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-muted">
                Return % till then
                <input className={`mt-1 ${inputCls}`} type="number" inputMode="decimal" step="0.5" value={plan.returnPct} onChange={(e) => setPlan({ returnPct: Number(e.target.value) || 0 })} />
              </label>
              <label className="text-xs text-muted">
                Inflation %
                <input className={`mt-1 ${inputCls}`} type="number" inputMode="decimal" step="0.5" value={plan.inflationPct} onChange={(e) => setPlan({ inflationPct: Number(e.target.value) || 0 })} />
              </label>
            </div>

            <div className={`rounded-xl px-3 py-2.5 text-sm ${m.normal ? "bg-pos-wash text-pos" : "bg-neg-wash text-neg"}`}>
              {m.normal ? "🟢 Normal exit" : "🔴 Early (premature) exit"} · {m.rule.text}
            </div>

            <label className="block text-xs text-muted">
              <span className="flex items-baseline justify-between">
                <span>Cash you take now</span>
                <b className="text-base font-semibold tabular-nums text-text">{s.lumpPct.toFixed(0)}%</b>
              </span>
              <input
                type="range"
                min={0}
                max={m.rule.maxLumpPct}
                step={1}
                value={Math.round(s.lumpPct)}
                onChange={(e) => setPlan({ lumpPct: Number(e.target.value) })}
                className="nps-range mt-2"
                aria-label="Cash share percent"
              />
              <span className="flex justify-between text-[11px]">
                <span>0%</span>
                {m.rule.maxLumpPct > TAX_FREE_LUMP_PCT && <span>{TAX_FREE_LUMP_PCT}% tax-free line</span>}
                <span>Max {m.rule.maxLumpPct}%</span>
              </span>
            </label>
          </div>

          <div className="flex flex-col gap-3">
            <div className="text-center">
              <div className="text-xs text-muted">NPS at {m.exitAge} (estimate)</div>
              <div className="text-[36px] font-semibold leading-tight tabular-nums">{compactInr(s.corpus)}</div>
            </div>
            <div className="mx-auto w-full max-w-[300px] text-text">
              <JarsScene cashPct={s.lumpPct} pensionPct={pensionPct} />
            </div>
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-xl border border-border bg-panel-alt p-3">
                <div className="text-xs text-muted">Cash now</div>
                <div className="text-xl font-semibold tabular-nums text-gold-light">{compactInr(s.lumpSum)}</div>
              </div>
              <div className="rounded-xl border border-border bg-panel-alt p-3">
                <div className="text-xs text-muted">Pension a month</div>
                <div className="text-xl font-semibold tabular-nums text-pos">{compactInr(s.monthlyPension)}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Exit breakdown">
          <h2 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">The breakdown</h2>
          <Row label="Corpus at exit" value={money(s.corpus)} hint={`${plan.returnPct}% a year, ${compactInr(m.monthly)}/mo rising ${plan.stepUpPct}% a year`} />
          <Row label="Cash, tax-free part" value={money(s.taxFreeLump)} tone="pos" hint={`🟢 up to ${TAX_FREE_LUMP_PCT}% of the corpus`} />
          {s.taxableLump > 0 && <Row label="Cash, taxable part" value={money(s.taxableLump)} tone="neg" hint={`🔴 above ${TAX_FREE_LUMP_PCT}%: about ${money(s.lumpTax)} tax at ${plan.slabPct}% + cess`} />}
          <Row label="Buys the annuity" value={money(s.annuity)} hint="Not taxed when bought" />
          <Row label="Pension a month" value={money(s.monthlyPension)} tone="pos" hint={`${plan.annuityRatePct}% a year on the annuity, for life`} />
          <Row label="Pension after tax" value={money(s.monthlyPensionAfterTax)} tone="warn" hint={`🟡 taxed as income at ${plan.slabPct}% + cess`} />
          <Row label="Pension in today's money" value={money(realPension)} hint={`At ${plan.inflationPct}% inflation over ${m.yearsToExit} years`} />
          {m.rule.surUpfront !== null && (
            <p className="mt-3 rounded-lg bg-gold-wash px-3 py-2 text-xs text-gold-light">
              Other option at this size: take {money(m.rule.surUpfront)} now and the remaining {money(Math.max(0, s.corpus - m.rule.surUpfront))} in instalments over at least 6 years (SUR), no annuity needed.
            </p>
          )}
          {m.rule.fullLumpAllowed && (
            <p className="mt-3 rounded-lg bg-pos-wash px-3 py-2 text-xs text-pos">🟢 At this size you may take everything; no annuity needed.</p>
          )}
        </section>

        <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Compare exit ages">
          <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Compare exit ages</h2>
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th scope="col" className="px-1 py-2 font-medium">Age</th>
                  <th scope="col" className="px-1 py-2 font-medium">Exit type</th>
                  <th scope="col" className="px-1 py-2 text-right font-medium">Corpus</th>
                  <th scope="col" className="px-1 py-2 text-right font-medium">Cash</th>
                  <th scope="col" className="px-1 py-2 text-right font-medium">Pension/mo</th>
                </tr>
              </thead>
              <tbody>
                {compare.map(({ age, r }) => (
                  <tr
                    key={age}
                    className={`cursor-pointer border-t border-row-border hover:bg-panel-alt ${age === m.exitAge ? "bg-gold-wash" : ""}`}
                    onClick={() => setPlan({ exitAge: age })}
                  >
                    <td className="px-1 py-2 font-semibold">{age === m.ageNow ? `${age} (now)` : age}</td>
                    <td className="px-1 py-2 text-xs">{r.normal ? "🟢 Normal" : "🔴 Early"}</td>
                    <td className="px-1 py-2 text-right tabular-nums">{compactInr(r.split.corpus)}</td>
                    <td className="px-1 py-2 text-right tabular-nums">
                      {compactInr(r.split.lumpSum)} <span className="text-[11px] text-muted">{r.split.lumpPct.toFixed(0)}%</span>
                    </td>
                    <td className="px-1 py-2 text-right tabular-nums">{compactInr(r.split.monthlyPension)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] text-muted">🟢 normal exit (60+, or 15 years for All Citizen) · 🔴 early exit, only 20% as cash. Tap a row to plan it.</p>
        </section>
      </div>

      <p className="px-1 text-[11px] leading-relaxed text-muted">
        Assumptions, all estimates: a steady {plan.returnPct}% yearly return; contributions start at {compactInr(m.monthly)}/mo and rise {plan.stepUpPct}% each year until exit; the pension is a plain life annuity at the rate you enter (insurers quoted roughly 6-7.5% in 2025-26; &ldquo;return of purchase price&rdquo; plans pay less and rates depend on your age then). Tax: up to {TAX_FREE_LUMP_PCT}% of the corpus as cash is tax-free; the rest and the pension are taxed at your slab plus 4% cess. Rules: PFRDA amendment notified 16 Dec 2025.
      </p>
    </>
  );
}
