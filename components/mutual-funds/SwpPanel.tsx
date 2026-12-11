"use client";

import { useMemo } from "react";
import { compactInr } from "@/lib/format-compact-inr";
import { formatMoney } from "@/lib/format-money";
import { runPlan } from "@/lib/mf-swp";
import { JourneyChart } from "./JourneyChart";
import { MoneyTank } from "./MfCartoons";
import { useMf } from "./mf-plan";
import { SliderField, yearsText } from "./mf-ui";

const money = (n: number) => formatMoney("IN", n);

/** Round a slider maximum up to a tidy number. */
function niceMax(n: number, step: number): number {
  return Math.max(step, Math.ceil(n / step) * step);
}

/**
 * Withdrawal tab: the plain SWP calculator Indian fund apps use (Groww,
 * ET Money, AMC sites). Four inputs: amount invested, withdrawal per
 * month, expected return, years. Three answers: total invested, total
 * withdrawn, value left at the end. Withdrawals stay the same every month.
 */
export function SwpPanel() {
  const { base, plan, setPlan } = useMf();
  const corpus = plan.swpCorpus ?? Math.round(base.currentValue);
  const ratePct = plan.swpReturnPct;
  const years = plan.swpYears;
  const suggested = Math.round((corpus * 0.04) / 12 / 500) * 500;
  const monthly = plan.swpMonthly ?? suggested;

  const res = useMemo(
    () => runPlan({ corpus, sip: 0, sipStepUpPct: 0, growYears: 0, swpMonthly: monthly, swpStepUpPct: 0, swpYears: years, returnPct: ratePct, swpReturnPct: ratePct }),
    [corpus, monthly, years, ratePct],
  );

  const lasts = res.depletedAfterMonths === null;
  const finalValue = res.endValue;
  const yearlyRate = corpus > 0 ? ((monthly * 12) / corpus) * 100 : 0;
  const tone = !lasts ? "red" : finalValue >= corpus ? "green" : "amber";
  const level = !lasts ? 0.05 : Math.max(0.12, Math.min(0.95, (finalValue / Math.max(1, corpus)) * 0.6));
  const startYear = Number(base.asOf.slice(0, 4));
  const rows = res.points.slice(1).map((p, i) => {
    const opening = res.points[i].value;
    const withdrawn = p.takenOut - res.points[i].takenOut;
    return { year: p.year, opening, withdrawn, returns: p.value - opening + withdrawn, closing: p.value };
  });

  const corpusMax = niceMax(Math.max(base.currentValue * 2, 1e6), 1e5);
  const monthlyMax = niceMax(Math.max((corpus * 0.12) / 12, 10000), 1000);
  const presets = [4, 6, 8];

  return (
    <>
      <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="SWP calculator">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">SWP calculator</h2>
          <span className="text-xs text-muted">Starts with your portfolio today · same amount every month</span>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-5">
            <SliderField
              label="Total investment"
              display={money(corpus)}
              min={0}
              max={corpusMax}
              step={10000}
              value={Math.min(corpus, corpusMax)}
              onChange={(v) => setPlan({ swpCorpus: v })}
              ends={["₹0", compactInr(corpusMax)]}
            />
            <SliderField
              label="Withdrawal per month"
              display={money(monthly)}
              min={0}
              max={monthlyMax}
              step={500}
              value={Math.min(monthly, monthlyMax)}
              onChange={(v) => setPlan({ swpMonthly: v })}
              ends={["₹0", compactInr(monthlyMax)]}
            />
            <SliderField
              label="Expected return (p.a.)"
              display={`${ratePct}%`}
              min={1}
              max={20}
              step={0.5}
              value={ratePct}
              onChange={(v) => setPlan({ swpReturnPct: v })}
              ends={["1%", "20%"]}
            />
            <SliderField label="Time period" display={`${years} yrs`} min={1} max={40} step={1} value={years} onChange={(v) => setPlan({ swpYears: v })} ends={["1 yr", "40 yrs"]} />

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="text-muted">Quick pick:</span>
              {presets.map((pct) => {
                const v = Math.round((corpus * pct) / 100 / 12 / 500) * 500;
                return (
                  <button key={pct} type="button" className="mf-chip-btn" aria-pressed={monthly === v} onClick={() => setPlan({ swpMonthly: v })}>
                    {pct}% a year · {compactInr(v)}/mo
                  </button>
                );
              })}
              {(plan.swpCorpus !== null || plan.swpMonthly !== null) && (
                <button type="button" className="mf-chip-btn" onClick={() => setPlan({ swpCorpus: null, swpMonthly: null })}>
                  ↺ Reset to my portfolio
                </button>
              )}
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <div className="grid grid-cols-[96px_minmax(0,1fr)] items-center gap-4 sm:grid-cols-[130px_minmax(0,1fr)]">
              <MoneyTank level={level} tone={tone} />
              <dl className="flex min-w-0 flex-col gap-2.5">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-sm text-muted">Total investment</dt>
                  <dd className="truncate font-semibold tabular-nums">{money(corpus)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-sm text-muted">Total withdrawal</dt>
                  <dd className="truncate font-semibold tabular-nums text-[#6fa8dc]">{money(res.totalWithdrawn)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-3 border-t border-row-border pt-2.5">
                  <dt className="text-sm">Final value</dt>
                  <dd className={`truncate text-2xl font-semibold tabular-nums ${tone === "green" ? "text-pos" : tone === "amber" ? "text-warn" : "text-neg"}`}>{money(finalValue)}</dd>
                </div>
              </dl>
            </div>

            <div className={`rounded-xl px-3 py-2.5 text-sm ${tone === "green" ? "bg-pos-wash text-pos" : tone === "amber" ? "bg-warn-wash text-warn" : "bg-neg-wash text-neg"}`}>
              {tone === "green" && `🟢 Your money lasts all ${years} years and still grows. You take out ${yearlyRate.toFixed(1)}% a year, less than it earns.`}
              {tone === "amber" && `🟡 Your money lasts all ${years} years, but slowly shrinks. You take out ${yearlyRate.toFixed(1)}% a year, more than it earns.`}
              {tone === "red" && `🔴 The money runs out after ${yearsText((res.depletedAfterMonths ?? 0) / 12)}. Lower the withdrawal or the period.`}
            </div>

            <JourneyChart points={res.points} growYears={0} startYear={startYear} />
          </div>
        </div>
      </section>

      <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Year by year">
        <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Year by year</h2>
        <div className="-mx-1 max-h-[420px] overflow-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="sticky top-0 bg-panel">
              <tr className="text-left text-xs text-muted">
                <th className="px-1 py-2 font-medium">Year</th>
                <th className="px-1 py-2 text-right font-medium">Start balance</th>
                <th className="px-1 py-2 text-right font-medium">Withdrawn</th>
                <th className="px-1 py-2 text-right font-medium">Returns earned</th>
                <th className="px-1 py-2 text-right font-medium">End balance</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.year} className="border-t border-row-border">
                  <td className="px-1 py-2">
                    {r.year} <span className="text-[11px] text-muted">({startYear + r.year})</span>
                  </td>
                  <td className="px-1 py-2 text-right tabular-nums">{compactInr(r.opening)}</td>
                  <td className="px-1 py-2 text-right tabular-nums text-[#6fa8dc]">{compactInr(r.withdrawn)}</td>
                  <td className="px-1 py-2 text-right tabular-nums text-pos">+{compactInr(Math.max(0, r.returns))}</td>
                  <td className={`px-1 py-2 text-right font-semibold tabular-nums ${r.closing >= r.opening ? "text-pos" : r.closing > 0 ? "text-warn" : "text-neg"}`}>
                    {r.closing >= r.opening ? "🟢" : r.closing > 0 ? "🟡" : "🔴"} {compactInr(r.closing)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-muted">🟢 balance grew that year · 🟡 balance went down · 🔴 money ran out</p>
      </section>

      <p className="px-1 text-[11px] leading-relaxed text-muted">
        Estimate with a steady {ratePct}% a year; real markets go up and down. Tax: each withdrawal is part your own money (not taxed) and part gain. On equity funds held over a year the gain is taxed at 12.5% above ₹1.25 lakh a year (20% if held a year or less); debt funds are taxed at your slab. Rules as of FY 2026-27.
      </p>
    </>
  );
}
