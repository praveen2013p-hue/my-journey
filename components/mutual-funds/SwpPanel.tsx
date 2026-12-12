"use client";

import { compactInr } from "@/lib/format-compact-inr";
import { formatMoney } from "@/lib/format-money";
import { swpCalculator } from "@/lib/mf-swp";
import { JourneyChart } from "./JourneyChart";
import { MoneyTank } from "./MfCartoons";
import { useMf } from "./mf-plan";
import { SliderInput, SmallNumberInput, yearsText } from "./mf-ui";

const money = (n: number) => formatMoney("IN", n);

/** One family member's mutual fund portfolio the calculator can start from. */
export interface SwpSource {
  id: string;
  name: string;
  currentValue: number;
  /** Latest entry's month, yyyy-mm-01. */
  asOf: string;
}

/** Round a slider maximum up to a tidy number. */
function niceMax(n: number, step: number): number {
  return Math.max(step, Math.ceil(n / step) * step);
}

const INFLATION_PICKS = [4, 5, 6, 7];

/**
 * Withdrawal tab: the plain SWP calculator Indian fund apps use (Groww,
 * ET Money, AMC sites), plus inflation. A toggle picks where the amount
 * comes from: a family member's portfolio (pre-filled with its value
 * today) or a plain calculator that fetches nothing. Every slider has a
 * typing box; money boxes group digits the Indian way as you type.
 * Answers show both the plain rupee figure and what it buys in today's money.
 */
export function SwpPanel({ sources }: { sources: SwpSource[] }) {
  const { base, plan, setPlan } = useMf();
  const plain = plan.swpMode === "plain";
  const fallback: SwpSource = { id: base.profileId, name: base.profileName, currentValue: base.currentValue, asOf: base.asOf };
  const source = sources.find((s) => s.id === (plan.swpSourceId ?? base.profileId)) ?? sources.find((s) => s.id === base.profileId) ?? fallback;
  const sourceValue = Math.round(source.currentValue);

  const corpus = plain ? plan.swpPlainCorpus : (plan.swpCorpus ?? sourceValue);
  const suggested = Math.round((corpus * 0.04) / 12 / 500) * 500;
  const monthly = plain ? plan.swpPlainMonthly : (plan.swpMonthly ?? suggested);
  const ratePct = plan.swpReturnPct;
  const years = plan.swpYears;
  const inf = plan.swpInflationPct;
  const stepUp = plan.swpStepUp;
  const setCorpus = (v: number) => setPlan(plain ? { swpPlainCorpus: v } : { swpCorpus: v });
  const setMonthly = (v: number) => setPlan(plain ? { swpPlainMonthly: v } : { swpMonthly: v });

  const res = swpCalculator({ corpus, monthly, returnPct: ratePct, years, inflationPct: inf, stepUp });

  const lasts = res.depletedAfterMonths === null;
  const finalValue = res.endValue;
  const yearlyRate = corpus > 0 ? ((monthly * 12) / corpus) * 100 : 0;
  const tone = !lasts ? "red" : finalValue >= corpus ? "green" : "amber";
  const realTone = !lasts ? "red" : res.finalToday >= corpus ? "green" : res.finalToday >= corpus * 0.5 ? "amber" : "red";
  const level = !lasts ? 0.05 : Math.max(0.12, Math.min(0.95, (finalValue / Math.max(1, corpus)) * 0.6));
  const startYear = plain ? new Date().getFullYear() : Number(source.asOf.slice(0, 4));
  const lastYear = res.rows.filter((r) => r.withdrawn > 0.5).at(-1)?.year ?? years;

  const corpusMax = niceMax(Math.max(corpus * 2, sourceValue * 2, 1e6), 1e5);
  const monthlyMax = niceMax(Math.max((corpus * 0.12) / 12, monthly * 1.5, 10000), 1000);
  const presets = [4, 6, 8];
  const overridden = !plain && (plan.swpCorpus !== null || plan.swpMonthly !== null);
  const toneText = (t: string) => (t === "green" ? "text-pos" : t === "amber" ? "text-warn" : "text-neg");
  const toneDot = (t: string) => (t === "green" ? "🟢" : t === "amber" ? "🟡" : "🔴");

  return (
    <>
      <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="SWP calculator">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">SWP calculator</h2>
          <div className="mf-seg" role="group" aria-label="Where the amount comes from">
            <button type="button" aria-pressed={!plain} onClick={() => setPlan({ swpMode: "portfolio" })}>
              📂 From a portfolio
            </button>
            <button type="button" aria-pressed={plain} onClick={() => setPlan({ swpMode: "plain" })}>
              🧮 Plain calculator
            </button>
          </div>
        </div>

        {!plain ? (
          <div className="mb-5 flex flex-wrap items-center gap-2 text-[11px]">
            <span className="text-muted">Whose portfolio:</span>
            {(sources.length ? sources : [fallback]).map((s) => (
              <button
                key={s.id}
                type="button"
                className="mf-chip-btn"
                aria-pressed={s.id === source.id}
                onClick={() => setPlan({ swpSourceId: s.id === base.profileId ? null : s.id, swpCorpus: null, swpMonthly: null })}
              >
                {s.name} · {compactInr(s.currentValue)}
              </button>
            ))}
          </div>
        ) : (
          <p className="mb-5 text-[11px] text-muted">Plain calculator: nothing is fetched from your portfolios. Type or slide any numbers.</p>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-5">
            <SliderInput
              label="Total investment"
              hint={!plain ? `${source.name}'s portfolio today: ${money(sourceValue)}` : undefined}
              kind="money"
              min={0}
              max={corpusMax}
              step={10000}
              value={corpus}
              onChange={setCorpus}
              ends={["₹0", compactInr(corpusMax)]}
            />
            <SliderInput
              label={stepUp ? "Withdrawal per month (first year)" : "Withdrawal per month"}
              kind="money"
              min={0}
              max={monthlyMax}
              step={500}
              value={monthly}
              onChange={setMonthly}
              ends={["₹0", compactInr(monthlyMax)]}
            />
            <SliderInput label="Expected return (p.a.)" kind="pct" min={1} max={20} step={0.5} boxMax={30} value={ratePct} onChange={(v) => setPlan({ swpReturnPct: v })} ends={["1%", "20%"]} />
            <SliderInput label="Time period" kind="years" min={1} max={40} step={1} boxMax={50} value={years} onChange={(v) => setPlan({ swpYears: Math.round(v) })} ends={["1 yr", "40 yrs"]} />

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="text-muted">Quick pick:</span>
              {presets.map((pct) => {
                const v = Math.round((corpus * pct) / 100 / 12 / 500) * 500;
                return (
                  <button key={pct} type="button" className="mf-chip-btn" aria-pressed={monthly === v} onClick={() => setMonthly(v)}>
                    {pct}% a year · {compactInr(v)}/mo
                  </button>
                );
              })}
              {overridden && (
                <button type="button" className="mf-chip-btn" onClick={() => setPlan({ swpCorpus: null, swpMonthly: null })}>
                  ↺ Reset to {source.name}&rsquo;s portfolio
                </button>
              )}
            </div>

            <div className="rounded-xl border border-border bg-panel-alt p-3" role="group" aria-label="Inflation">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span>Inflation (p.a.)</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {INFLATION_PICKS.map((p) => (
                    <button key={p} type="button" className="mf-chip-btn" aria-pressed={inf === p} onClick={() => setPlan({ swpInflationPct: p })}>
                      {p}%
                    </button>
                  ))}
                  <SmallNumberInput label="Inflation (p.a.)" suffix="%" min={0} max={15} value={inf} onChange={(v) => setPlan({ swpInflationPct: v })} />
                </div>
              </div>
              <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1 h-4 w-4 accent-[#c9a24a]" checked={stepUp} onChange={(e) => setPlan({ swpStepUp: e.target.checked })} />
                <span>
                  Raise my withdrawal with inflation every year
                  <span className="block text-[11px] text-muted">So it buys the same each year. Off = the same rupee amount every month.</span>
                </span>
              </label>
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
                <div>
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-sm text-muted">Total withdrawal</dt>
                    <dd className="truncate font-semibold tabular-nums text-[#6fa8dc]">{money(res.totalWithdrawn)}</dd>
                  </div>
                  <p className="text-right text-[11px] text-muted">≈ {money(res.totalWithdrawnToday)} in today&rsquo;s money</p>
                </div>
                <div className="border-t border-row-border pt-2.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="whitespace-nowrap text-sm">Final value</dt>
                    <dd className={`min-w-0 break-all text-right text-xl sm:text-2xl font-semibold tabular-nums ${toneText(tone)}`}>{money(finalValue)}</dd>
                  </div>
                  <p className={`text-right text-xs ${toneText(realTone)}`}>
                    {toneDot(realTone)} Buys what <b className="tabular-nums">{money(res.finalToday)}</b> buys today
                  </p>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-border bg-panel-alt p-3 text-sm" aria-label="Purchasing power in today's money">
              <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-gold-light">Buying power today · {inf}% inflation</h3>
              <ul className="flex flex-col gap-1.5">
                <li className="flex items-baseline justify-between gap-3">
                  <span className="text-muted">Final value after {years} {years === 1 ? "yr" : "yrs"} ({startYear + years})</span>
                  <span className="shrink-0 text-right tabular-nums">
                    {money(finalValue)} → <b className={toneText(realTone)}>{money(res.finalToday)}</b>
                  </span>
                </li>
                <li className="flex items-baseline justify-between gap-3">
                  <span className="text-muted">
                    Monthly withdrawal in year {lastYear} ({startYear + lastYear - 1})
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    {money(res.lastMonthly)} → <b className={stepUp ? "text-pos" : "text-warn"}>{money(res.lastMonthlyToday)}</b>
                  </span>
                </li>
              </ul>
              <p className="mt-2 text-[11px] text-muted">
                {stepUp
                  ? `Your withdrawal rises ${inf}% a year, so it always buys what ${money(monthly)} buys today.`
                  : `A fixed ${money(monthly)} a month buys less each year: by year ${lastYear} it is worth about ${money(res.lastMonthlyToday)} in today's money. Tick "raise with inflation" to keep it level.`}
              </p>
            </div>

            <div className={`rounded-xl px-3 py-2.5 text-sm ${tone === "green" ? "bg-pos-wash text-pos" : tone === "amber" ? "bg-warn-wash text-warn" : "bg-neg-wash text-neg"}`}>
              {tone === "green" && `🟢 Your money lasts all ${years} years and still grows. You take out ${yearlyRate.toFixed(1)}% a year to start, less than it earns.`}
              {tone === "amber" && `🟡 Your money lasts all ${years} years, but slowly shrinks. You take out ${yearlyRate.toFixed(1)}% a year to start${stepUp ? ", rising with inflation" : ", more than it earns"}.`}
              {tone === "red" && `🔴 The money runs out after ${yearsText((res.depletedAfterMonths ?? 0) / 12)}. Lower the withdrawal or the period.`}
            </div>

            <JourneyChart points={res.points} growYears={0} startYear={startYear} />
          </div>
        </div>
      </section>

      <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Year by year">
        <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Year by year</h2>
        <div className="-mx-1 max-h-[420px] overflow-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="sticky top-0 bg-panel">
              <tr className="text-left text-xs text-muted">
                <th scope="col" className="px-1 py-2 font-medium">Year</th>
                <th scope="col" className="px-1 py-2 text-right font-medium">Start balance</th>
                <th scope="col" className="px-1 py-2 text-right font-medium">{stepUp ? "Per month" : "Withdrawn"}</th>
                {stepUp && <th scope="col" className="px-1 py-2 text-right font-medium">Withdrawn</th>}
                <th scope="col" className="px-1 py-2 text-right font-medium">Returns earned</th>
                <th scope="col" className="px-1 py-2 text-right font-medium">End balance</th>
                <th scope="col" className="px-1 py-2 text-right font-medium">In today&rsquo;s money</th>
              </tr>
            </thead>
            <tbody>
              {res.rows.map((r) => (
                <tr key={r.year} className="border-t border-row-border">
                  <td className="px-1 py-2">
                    {r.year} <span className="text-[11px] text-muted">({startYear + r.year})</span>
                  </td>
                  <td className="px-1 py-2 text-right tabular-nums">{compactInr(r.opening)}</td>
                  {stepUp && <td className="px-1 py-2 text-right tabular-nums">{compactInr(r.monthly)}</td>}
                  <td className="px-1 py-2 text-right tabular-nums text-[#6fa8dc]">{compactInr(r.withdrawn)}</td>
                  <td className="px-1 py-2 text-right tabular-nums text-pos">+{compactInr(Math.max(0, r.returns))}</td>
                  <td className={`px-1 py-2 text-right font-semibold tabular-nums ${r.closing >= r.opening ? "text-pos" : r.closing > 0 ? "text-warn" : "text-neg"}`}>
                    {r.closing >= r.opening ? "🟢" : r.closing > 0 ? "🟡" : "🔴"} {compactInr(r.closing)}
                  </td>
                  <td className="px-1 py-2 text-right tabular-nums text-muted">{compactInr(r.closingToday)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-muted">🟢 balance grew that year · 🟡 balance went down · 🔴 money ran out · last column = end balance in today&rsquo;s money at {inf}% inflation</p>
      </section>

      <p className="px-1 text-[11px] leading-relaxed text-muted">
        Estimate with a steady {ratePct}% a year; real markets go up and down. &ldquo;Today&rsquo;s money&rdquo; divides a future amount by {inf}% inflation for each year that passes, so it shows what it would buy now. Tax: each withdrawal is part your own money (not taxed) and part gain. On equity funds held over a year the gain is taxed at 12.5% above ₹1.25 lakh a year (20% if held a year or less); debt funds are taxed at your slab. Rules as of FY 2026-27.
      </p>
    </>
  );
}
