"use client";

import { useMemo } from "react";
import { compactInr } from "@/lib/format-compact-inr";
import { formatMoney } from "@/lib/format-money";
import {
  MF_TAX,
  badStartReturns,
  maxSwpForYears,
  monteCarlo,
  monthsBetween,
  perpetualSwp,
  realValue,
  runPlan,
  swpTaxForYear,
  taxFreeMonthlySwp,
  withdrawalRateTone,
  type PlanInput,
} from "@/lib/mf-swp";
import { JourneyChart } from "./JourneyChart";
import { MoneyTank } from "./MfCartoons";
import { useMf } from "./mf-plan";
import { MixNote, NumberField, Readout, Row, SliderField, TONE_DOT, TONE_TEXT, toneOfOdds, yearsText } from "./mf-ui";

const money = (n: number) => formatMoney("IN", n);

const RULE_ROWS: Array<{ fund: string; short: string; long: string; dot: string }> = [
  { fund: "Equity, ELSS, index, equity-taxed hybrid", short: "≤ 12 months: 20%", long: "> 12 months: 12.5% above ₹1.25 L a year", dot: "🟢" },
  { fund: "International, gold, 35-65% equity hybrid", short: "≤ 24 months: your slab", long: "> 24 months: 12.5%, no exemption", dot: "🟡" },
  { fund: "Debt, liquid, conservative hybrid (bought after Mar 2023)", short: "Your slab", long: "Your slab (no long-term benefit)", dot: "🔴" },
];

/** Withdrawal tab: how much SWP the portfolio can pay today, what an amount does over the years, and the tax on it. */
export function SwpPanel() {
  const { base, plan, setPlan, unitized, mix, mixFromFunds, volPct } = useMf();
  const corpus = base.currentValue;
  const r = plan.swpReturnPct;
  const inf = plan.inflationPct;
  const years = plan.horizonYears;

  const tiers = useMemo(() => {
    const forever = perpetualSwp(corpus, r, inf);
    const horizon = maxSwpForYears(corpus, r, inf, years);
    return { forever, horizon, rule4: (corpus * 0.04) / 12 };
  }, [corpus, r, inf, years]);

  const chosen = plan.swpMonthly ?? Math.max(0, Math.round(tiers.forever / 500) * 500);
  const sliderMax = Math.max(10000, Math.ceil((Math.max(tiers.horizon * 1.8, tiers.rule4 * 2.5) || 10000) / 1000) * 1000);

  const sim = useMemo(() => {
    const input: PlanInput = { corpus, sip: 0, sipStepUpPct: 0, growYears: 0, swpMonthly: chosen, swpStepUpPct: inf, swpYears: years, returnPct: r, swpReturnPct: r };
    const det = runPlan(input);
    const mc = monteCarlo(input, volPct, 400);
    const bad = runPlan(input, badStartReturns(input));
    return { det, mc, bad };
  }, [corpus, chosen, inf, years, r, volPct]);

  const tax = useMemo(() => swpTaxForYear({ unitized, monthly: chosen, returnPct: r, slabPct: plan.slabPct, mix }), [unitized, chosen, r, plan.slabPct, mix]);
  const taxFree = useMemo(
    () => taxFreeMonthlySwp({ unitized, returnPct: r, slabPct: plan.slabPct, mix, cap: Math.max(sliderMax, 1000) }),
    [unitized, r, plan.slabPct, mix, sliderMax],
  );
  const longTermPct = useMemo(() => {
    const total = unitized.lots.reduce((s, l) => s + l.units, 0);
    if (!total || !unitized.latestMonth) return 0;
    const old = unitized.lots.filter((l) => monthsBetween(l.month, unitized.latestMonth as string) > MF_TAX.equityLongAfterMonths).reduce((s, l) => s + l.units, 0);
    return (old / total) * 100;
  }, [unitized]);

  const ratePct = corpus > 0 ? ((chosen * 12) / corpus) * 100 : 0;
  const rateTone = withdrawalRateTone(ratePct);
  const oddsTone = toneOfOdds(sim.mc.successPct);
  const lasts = sim.det.depletedAfterMonths === null;
  const tone = !lasts ? "red" : oddsTone;
  const endReal = realValue(sim.det.endValue, inf, years);
  const level = lasts ? Math.max(0.12, Math.min(0.95, (endReal / Math.max(1, corpus)) * 0.8)) : 0.06;
  const startYear = Number(base.asOf.slice(0, 4));

  // Bucket plan for this SWP: 2 years safe, 3 more steady, the rest growing.
  const yearly = (k: number) => chosen * 12 * Math.pow(1 + inf / 100, k);
  const safeBucket = Math.min(corpus, yearly(0) + yearly(1));
  const steadyBucket = Math.min(Math.max(0, corpus - safeBucket), yearly(2) + yearly(3) + yearly(4));
  const growBucket = Math.max(0, corpus - safeBucket - steadyBucket);

  return (
    <>
      <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="SWP you can do today">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]">
          <div className="min-w-0">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">SWP you can do today</h2>
            <p className="mt-1 text-xs text-muted">
              On today&apos;s {money(corpus)}, earning {r}% a year while you withdraw, with the SWP raised {inf}% every year for inflation.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setPlan({ swpMonthly: Math.round(tiers.forever / 500) * 500 })}
                className="mf-tier rounded-xl border border-border bg-panel-alt p-3 pl-4 text-left hover:border-pos-border"
                style={{ "--mf-tier": "var(--color-pos)" } as React.CSSProperties}
              >
                <div className="text-xs text-muted">🟢 For ever</div>
                <div className="mt-1 truncate text-2xl font-semibold tabular-nums text-pos">{money(tiers.forever)}</div>
                <div className="text-[11px] text-muted">a month · keeps its buying power (steady returns)</div>
              </button>
              <button
                type="button"
                onClick={() => setPlan({ swpMonthly: Math.floor(tiers.horizon / 500) * 500 })}
                className="mf-tier rounded-xl border border-border bg-panel-alt p-3 pl-4 text-left hover:border-warn-border"
                style={{ "--mf-tier": "var(--color-warn)" } as React.CSSProperties}
              >
                <div className="text-xs text-muted">🟡 Lasts exactly {years} years</div>
                <div className="mt-1 truncate text-2xl font-semibold tabular-nums text-warn">{money(tiers.horizon)}</div>
                <div className="text-[11px] text-muted">a month · reaches ₹0 at year {years}</div>
              </button>
              <button
                type="button"
                onClick={() => setPlan({ swpMonthly: Math.round(tiers.rule4 / 500) * 500 })}
                className="mf-tier rounded-xl border border-border bg-panel-alt p-3 pl-4 text-left hover:border-gold-border"
              >
                <div className="text-xs text-muted">⚪ Classic 4% rule</div>
                <div className="mt-1 truncate text-2xl font-semibold tabular-nums">{money(tiers.rule4)}</div>
                <div className="text-[11px] text-muted">a month · the US rule of thumb</div>
              </button>
            </div>
            <p className="mt-3 text-[11px] text-muted">Tap a card to try it below. Above the 🟡 amount the money runs out before {years} years if returns are steady.</p>
          </div>
          <div className="mx-auto w-full max-w-[240px]">
            <MoneyTank level={level} tone={tone} />
            <p className="mt-1 text-center text-[11px] text-muted">The tank after {years} years at your SWP, in today&apos;s money</p>
          </div>
        </div>
      </section>

      <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Try an SWP amount">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Try an amount</h2>
          <span className="text-xs text-muted">Estimates, not a promise: markets don&apos;t move in a straight line</span>
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div className="flex flex-col gap-4">
            <SliderField
              label="SWP a month (first year)"
              display={money(chosen)}
              min={0}
              max={sliderMax}
              step={500}
              value={Math.min(chosen, sliderMax)}
              onChange={(v) => setPlan({ swpMonthly: v })}
              ends={["₹0", compactInr(sliderMax)]}
            />
            <div className="grid grid-cols-2 gap-3">
              <Readout label="Withdrawal rate" value={`${ratePct.toFixed(1)}% a year`} tone={rateTone} hint={rateTone === "green" ? "4% or less: comfortable" : rateTone === "amber" ? "4-6%: watch it" : "Over 6%: high"} />
              <Readout
                label="Money lasts"
                value={lasts ? `All ${years} yrs` : yearsText((sim.det.depletedAfterMonths ?? 0) / 12)}
                tone={lasts ? "green" : "red"}
                hint={lasts ? `${compactInr(endReal)} left in today's money` : "with steady returns"}
              />
              <Readout
                label="Odds it lasts"
                value={`${Math.round(sim.mc.successPct)}%`}
                tone={oddsTone}
                hint={`${sim.mc.paths} random market paths, ±${volPct}% a year`}
              />
              <Readout
                label="Bad start test"
                value={sim.bad.depletedAfterMonths === null ? "Survives" : `Lasts ${yearsText(sim.bad.depletedAfterMonths / 12)}`}
                tone={sim.bad.depletedAfterMonths === null ? "green" : "red"}
                hint="−20% then −10% in the first 2 years"
              />
            </div>
            <div className={`rounded-xl px-3 py-2.5 text-sm ${tone === "green" ? "bg-pos-wash text-pos" : tone === "amber" ? "bg-warn-wash text-warn" : "bg-neg-wash text-neg"}`}>
              {TONE_DOT[tone]}{" "}
              {tone === "green"
                ? "This SWP looks sustainable: the money outlasts your horizon in most market paths."
                : tone === "amber"
                  ? "Borderline: steady returns are fine, but a few bad years early on could cut it short."
                  : lasts
                    ? "Risky: many market paths run out before the end. Consider a smaller SWP."
                    : "Too high: even with steady returns the money runs out early."}
            </div>
          </div>
          <div className="min-w-0">
            <JourneyChart points={sim.det.points} bands={sim.mc.bands} growYears={0} startYear={startYear} />
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Tax on this SWP">
          <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Tax on this SWP, next 12 months</h2>
          <p className="mb-3 text-[11px] text-muted">Oldest units sell first (FIFO). Each rupee out is part your own money (not taxed) and part gain.</p>
          <Row label="Withdrawn in 12 months" value={money(tax.withdrawn)} />
          <Row label="Your own money coming back" value={money(tax.principal)} tone="pos" hint="🟢 not taxed" />
          {tax.equityLong !== 0 && (
            <Row
              label="Equity long-term gain"
              value={money(tax.equityLong)}
              tone={tax.equityLong <= MF_TAX.equityLtcgExemption ? "pos" : "warn"}
              hint={`${tax.equityLong <= MF_TAX.equityLtcgExemption ? "🟢 all inside" : "🟡 above"} the ₹1.25 L yearly exemption · 12.5% on the rest`}
            />
          )}
          {tax.equityShort !== 0 && <Row label="Equity short-term gain" value={money(tax.equityShort)} tone="neg" hint="🔴 units under 12 months · 20%" />}
          {tax.otherLong + tax.otherShort !== 0 && (
            <Row label="International / gold gain" value={money(tax.otherLong + tax.otherShort)} tone="warn" hint="🟡 12.5% after 2 years, slab before" />
          )}
          {tax.debt !== 0 && <Row label="Debt fund gain" value={money(tax.debt)} tone="neg" hint={`🔴 taxed at your ${plan.slabPct}% slab`} />}
          <Row label="Tax incl. 4% cess" value={money(tax.tax)} tone={tax.tax > 0 ? "neg" : "pos"} hint={`${tax.effectiveRatePct.toFixed(2)}% of what you withdraw`} />
          <Row label="In hand a month" value={money(tax.netInHand / 12)} tone="pos" hint="Average after tax" />
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-lg bg-pos-wash px-3 py-2 text-xs text-pos">
              🟢 Up to <b className="tabular-nums">{money(taxFree)}</b>/mo keeps equity gains tax-free this year
            </div>
            <div className="rounded-lg bg-gold-wash px-3 py-2 text-xs text-gold-light">
              {longTermPct.toFixed(0)}% of your units are over 12 months old (long-term)
            </div>
          </div>
          <MixNote mix={mix} fromFunds={mixFromFunds} />
        </section>

        <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Bucket plan">
          <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Bucket plan for this SWP</h2>
          <p className="mb-3 text-[11px] text-muted">Keeps a market fall from forcing you to sell equity low. Refill bucket 1 from bucket 3 in good years.</p>
          {[
            { n: "1", name: "Safe: next 2 years of SWP", where: "Liquid / short debt fund", v: safeBucket, c: "#6c8ec9" },
            { n: "2", name: "Steady: years 3 to 5", where: "Conservative hybrid / BAF", v: steadyBucket, c: "#c9a24a" },
            { n: "3", name: "Growth: everything else", where: "Equity funds", v: growBucket, c: "#5fae69" },
          ].map((b) => (
            <div key={b.n} className="border-t border-row-border py-2.5 first:border-t-0">
              <div className="flex items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm">
                    <span className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold text-bg" style={{ background: b.c }}>
                      {b.n}
                    </span>
                    {b.name}
                  </div>
                  <div className="text-[11px] text-muted">{b.where}</div>
                </div>
                <div className="shrink-0 text-right font-semibold tabular-nums">{money(b.v)}</div>
              </div>
              <div className="mf-bar mt-2">
                <span style={{ width: `${corpus > 0 ? (b.v / corpus) * 100 : 0}%`, background: b.c }} />
              </div>
            </div>
          ))}
          <ul className="mt-3 space-y-1 text-[11px] text-muted">
            <li>• Set the SWP on the growth option (not IDCW), from units over 12 months old.</li>
            <li>• Most equity funds charge about 1% exit load in the first year: check your scheme.</li>
            <li>• Use the ₹1.25 L tax-free long-term gain every financial year (Apr-Mar).</li>
          </ul>
        </section>
      </div>

      <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Assumptions">
        <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Your assumptions</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <NumberField label="Return while withdrawing %" value={plan.swpReturnPct} step={0.5} onChange={(v) => setPlan({ swpReturnPct: v })} />
          <NumberField label="Inflation %" value={plan.inflationPct} step={0.5} onChange={(v) => setPlan({ inflationPct: v })} />
          <NumberField label="Years it must last" value={plan.horizonYears} step={1} min={1} max={60} onChange={(v) => setPlan({ horizonYears: Math.max(1, Math.min(60, Math.round(v))) })} />
          <label className="text-xs text-muted">
            Tax slab %
            <select className="mt-1 h-10 w-full rounded-lg border border-border-strong bg-field px-2.5 text-sm text-text" value={plan.slabPct} onChange={(e) => setPlan({ slabPct: Number(e.target.value) })}>
              {[0, 5, 10, 15, 20, 25, 30].map((v) => (
                <option key={v} value={v}>
                  {v}%
                </option>
              ))}
            </select>
          </label>
          <NumberField label="Market swings ± % a year" value={volPct} step={1} min={0} max={40} onChange={(v) => setPlan({ volPct: v })} />
        </div>
        <div className="mt-5 -mx-1 overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="px-1 py-2 font-medium">Fund type</th>
                <th className="px-1 py-2 font-medium">Short-term</th>
                <th className="px-1 py-2 font-medium">Long-term</th>
              </tr>
            </thead>
            <tbody>
              {RULE_ROWS.map((row) => (
                <tr key={row.fund} className="border-t border-row-border">
                  <td className="px-1 py-2">
                    {row.dot} {row.fund}
                  </td>
                  <td className="px-1 py-2 text-xs">{row.short}</td>
                  <td className={`px-1 py-2 text-xs ${TONE_TEXT[row.dot === "🟢" ? "green" : row.dot === "🟡" ? "amber" : "red"]}`}>{row.long}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          🟢 lowest tax · 🟡 middle · 🔴 highest. Rules: {MF_TAX.source}. Plus 4% cess; surcharge (at most 15% on these gains) and the 87A rebate (not available on these gains) are left out. All figures are estimates from your record: the app rebuilds your units month by month from the values you entered, so they can differ a little from your fund statement.
        </p>
      </section>
    </>
  );
}
