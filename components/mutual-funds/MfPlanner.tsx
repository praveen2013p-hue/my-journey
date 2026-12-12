"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { compactInr } from "@/lib/format-compact-inr";
import { formatMoney } from "@/lib/format-money";
import {
  badStartReturns,
  monteCarlo,
  perpetualSwp,
  realValue,
  requiredSipForSwp,
  runPlan,
  type PlanInput,
} from "@/lib/mf-swp";
import { JourneyChart } from "./JourneyChart";
import { MoneyTank } from "./MfCartoons";
import { useMf } from "./mf-plan";
import { NumberField, Readout, SliderField, TONE_DOT, TONE_TEXT, toneOfOdds, yearsText, type Tone } from "./mf-ui";

const money = (n: number) => formatMoney("IN", n);
type Mf = ReturnType<typeof useMf>;

/** SWP wanted per month in today's money: your figure, else what the projected corpus can pay for ever. */
export function plannerSwpToday(mf: Mf): number {
  const { plan, base, returnPct } = mf;
  if (plan.swpToday !== null) return plan.swpToday;
  const grown = runPlan({
    corpus: base.currentValue,
    sip: plan.sipMonthly ?? base.latestSip,
    sipStepUpPct: plan.stepUpPct,
    growYears: plan.growYears,
    swpMonthly: 0,
    swpStepUpPct: 0,
    swpYears: 0,
    returnPct,
    swpReturnPct: plan.swpReturnPct,
  }).endValue;
  const forever = perpetualSwp(grown, plan.swpReturnPct, plan.inflationPct);
  return Math.max(0, Math.round(realValue(forever, plan.inflationPct, plan.growYears) / 1000) * 1000);
}

export function plannerInput(mf: Mf): PlanInput {
  const { plan, base, returnPct } = mf;
  const today = plannerSwpToday(mf);
  return {
    corpus: base.currentValue,
    sip: plan.sipMonthly ?? base.latestSip,
    sipStepUpPct: plan.stepUpPct,
    growYears: plan.growYears,
    swpMonthly: today * Math.pow(1 + plan.inflationPct / 100, plan.growYears),
    swpStepUpPct: plan.inflationPct,
    swpYears: plan.horizonYears,
    returnPct,
    swpReturnPct: plan.swpReturnPct,
  };
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

/** Planner tab: grow with a SIP, then live off an SWP. Animated journey, odds, scenarios and what it takes. */
export function MfPlanner() {
  const mf = useMf();
  const { plan, setPlan, base, returnPct, volPct } = mf;
  const input = useMemo(() => plannerInput(mf), [mf]);
  const swpToday = plannerSwpToday(mf);
  const sip = plan.sipMonthly ?? base.latestSip;
  const inf = plan.inflationPct;

  const res = useMemo(() => runPlan(input), [input]);
  const mc = useMemo(() => monteCarlo(input, volPct, 400), [input, volPct]);
  const needSip = useMemo(() => (res.depletedAfterMonths === null ? null : requiredSipForSwp(input)), [input, res.depletedAfterMonths]);
  const scenarios = useMemo(() => {
    const row = (label: string, inp: PlanInput, yr?: Parameters<typeof runPlan>[1]) => ({ label, r: runPlan(inp, yr) });
    return [
      row(`Cautious (${returnPct - 3}% / ${plan.swpReturnPct - 2}%)`, { ...input, returnPct: returnPct - 3, swpReturnPct: plan.swpReturnPct - 2 }),
      row(`Your plan (${returnPct}% / ${plan.swpReturnPct}%)`, input),
      row(`Good (${returnPct + 3}% / ${plan.swpReturnPct + 2}%)`, { ...input, returnPct: returnPct + 3, swpReturnPct: plan.swpReturnPct + 2 }),
      row("Bad start to SWP (−20%, −10%)", input, badStartReturns(input)),
    ];
  }, [input, returnPct, plan.swpReturnPct]);
  const stepUps = useMemo(
    () => [0, 5, 10, 15].map((s) => ({ s, r: runPlan({ ...input, sipStepUpPct: s }) })),
    [input],
  );

  // Playback: walk a cursor through the years.
  const reduced = usePrefersReducedMotion();
  const total = res.points[res.points.length - 1]?.year ?? 0;
  const [cursor, setCursor] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const raf = useRef<number | null>(null);
  useEffect(() => {
    if (!playing) return;
    const duration = Math.min(9000, Math.max(4000, total * 180));
    let start: number | null = null;
    const tick = (t: number) => {
      if (start === null) start = t;
      const k = Math.min(1, (t - start) / duration);
      setCursor(Math.round(k * total));
      if (k < 1) raf.current = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current !== null) cancelAnimationFrame(raf.current);
    };
  }, [playing, total]);

  const shownYear = cursor ?? total;
  const at = res.points.find((p) => p.year >= shownYear) ?? res.points[res.points.length - 1];
  // Full tank = the money when the SWP starts: it fills while growing, and stays full while the SWP doesn't eat into it.
  const fullAt = Math.max(1, res.corpusAtSwp || res.points[0]?.value || 1);
  const lasts = res.depletedAfterMonths === null;
  const tone: Tone = lasts ? toneOfOdds(mc.successPct) : "red";
  const startYear = Number(base.asOf.slice(0, 4));
  const realAtSwp = realValue(res.corpusAtSwp, inf, plan.growYears);
  const sipMax = Math.max(100000, Math.ceil((sip * 4) / 10000) * 10000);
  const swpMax = Math.max(50000, Math.ceil((swpToday * 3) / 10000) * 10000);

  return (
    <>
      <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Money journey planner">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Grow, then live off it</h2>
          <span className="text-xs text-muted">Move the sliders: everything below updates live</span>
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
          <div className="flex flex-col gap-4">
            <SliderField
              label="SIP a month from now"
              display={money(sip)}
              min={0}
              max={sipMax}
              step={1000}
              value={Math.min(sip, sipMax)}
              onChange={(v) => setPlan({ sipMonthly: v })}
              ends={["₹0", compactInr(sipMax)]}
            />
            <SliderField label="SIP raise every year" display={`${plan.stepUpPct}%`} min={0} max={25} step={1} value={plan.stepUpPct} onChange={(v) => setPlan({ stepUpPct: v })} ends={["0%", "25%"]} />
            <SliderField label="Years until the SWP starts" display={`${plan.growYears} yrs · ${startYear + plan.growYears}`} min={0} max={40} step={1} value={plan.growYears} onChange={(v) => setPlan({ growYears: v })} ends={["Now", "40 yrs"]} />
            <SliderField
              label="SWP you want a month (today's money)"
              display={money(swpToday)}
              min={0}
              max={swpMax}
              step={1000}
              value={Math.min(swpToday, swpMax)}
              onChange={(v) => setPlan({ swpToday: v })}
              ends={["₹0", compactInr(swpMax)]}
            />
            <SliderField label="Years the SWP must last" display={`${plan.horizonYears} yrs`} min={5} max={50} step={1} value={plan.horizonYears} onChange={(v) => setPlan({ horizonYears: v })} ends={["5", "50"]} />
            <div className="grid grid-cols-3 gap-3">
              <NumberField label="Return growing %" value={returnPct} step={0.5} onChange={(v) => setPlan({ returnPct: v })} />
              <NumberField label="Return in SWP %" value={plan.swpReturnPct} step={0.5} onChange={(v) => setPlan({ swpReturnPct: v })} />
              <NumberField label="Inflation %" value={inf} step={0.5} onChange={(v) => setPlan({ inflationPct: v })} />
            </div>
            <div className="flex flex-wrap gap-2 text-[11px]">
              {plan.sipMonthly !== null && (
                <button type="button" className="mf-chip-btn" onClick={() => setPlan({ sipMonthly: null })}>
                  ↺ Use my real SIP ({compactInr(base.latestSip)})
                </button>
              )}
              {plan.swpToday !== null && (
                <button type="button" className="mf-chip-btn" onClick={() => setPlan({ swpToday: null })}>
                  ↺ Suggested SWP
                </button>
              )}
              {plan.returnPct !== null && (
                <button type="button" className="mf-chip-btn" onClick={() => setPlan({ returnPct: null })}>
                  ↺ Return from my XIRR
                </button>
              )}
            </div>
          </div>

          <div className="min-w-0">
            <div className="grid grid-cols-[110px_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[150px_minmax(0,1fr)]">
              <MoneyTank level={Math.max(0.04, Math.min(1, at.value / fullAt)) * 0.92} tone={tone} sipIn={at.phase === "grow"} outflow={at.phase === "swp"} inflow />
              <div className="min-w-0">
                <div className="text-xs text-muted">
                  {startYear + at.year} · {at.phase === "grow" ? "🌱 growing with SIP" : "💧 paying the SWP"}
                </div>
                <div className="mt-0.5 truncate text-[30px] font-semibold leading-tight tabular-nums">{compactInr(at.value)}</div>
                <div className="mt-1 grid grid-cols-2 gap-x-3 text-[11px] text-muted">
                  <span>Put in: <b className="tabular-nums text-text">{compactInr(at.putIn)}</b></span>
                  <span>Taken out: <b className="tabular-nums text-text">{compactInr(at.takenOut)}</b></span>
                  {at.phase === "swp" && (
                    <span className="col-span-2">
                      SWP then: <b className="tabular-nums text-text">{compactInr(at.swp)}/mo</b> (= {compactInr(realValue(at.swp, inf, at.year))} today)
                    </span>
                  )}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  {!reduced && (
                    <button
                      type="button"
                      onClick={() => {
                        setCursor(0);
                        setPlaying(true);
                      }}
                      className="flex min-h-[40px] items-center gap-1.5 rounded-lg border border-gold bg-gold px-3 text-sm font-semibold text-bg hover:bg-gold-hover"
                    >
                      {playing ? "⏸ Playing…" : "▶ Play the journey"}
                    </button>
                  )}
                  <input
                    type="range"
                    min={0}
                    max={total}
                    step={1}
                    value={shownYear}
                    onChange={(e) => {
                      setPlaying(false);
                      setCursor(Number(e.target.value));
                    }}
                    className="nps-range min-w-0 flex-1"
                    aria-label="Year to show"
                  />
                </div>
              </div>
            </div>
            <div className="mt-4">
              <JourneyChart points={res.points} bands={mc.bands} growYears={plan.growYears} cursorYear={cursor} startYear={startYear} />
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Readout label="When the SWP starts" value={compactInr(res.corpusAtSwp)} hint={`≈ ${compactInr(realAtSwp)} in today's money`} />
        <Readout label="First SWP" value={`${compactInr(input.swpMonthly)}/mo`} hint={`= ${compactInr(swpToday)} today, +${inf}% a year`} />
        <Readout
          label="Money lasts"
          value={lasts ? `All ${plan.horizonYears} yrs` : yearsText((res.depletedAfterMonths ?? 0) / 12)}
          tone={lasts ? "green" : "red"}
          hint={lasts ? `${compactInr(realValue(res.endValue, inf, total))} left, today's money` : "with steady returns"}
        />
        <Readout label="Odds it lasts" value={`${Math.round(mc.successPct)}%`} tone={toneOfOdds(mc.successPct)} hint={`${mc.paths} random paths, ±${volPct}%/yr`} />
      </div>

      <div className={`rounded-xl px-4 py-3 text-sm ${tone === "green" ? "bg-pos-wash text-pos" : tone === "amber" ? "bg-warn-wash text-warn" : "bg-neg-wash text-neg"}`}>
        {TONE_DOT[tone]}{" "}
        {lasts && tone === "green" && `Your SWP of ${compactInr(swpToday)}/mo in today's money looks safe for ${plan.horizonYears} years, even in most rough markets.`}
        {lasts && tone === "amber" && "It works with steady returns, but rough markets break it in some paths. A slightly bigger SIP or smaller SWP adds safety."}
        {lasts && tone === "red" && "It works only with steady returns. Most rough-market paths run out: lower the SWP or invest more."}
        {!lasts && (needSip !== null ? `To make it last ${plan.horizonYears} years, the SIP needs to be about ${compactInr(needSip)}/mo (rising ${plan.stepUpPct}% a year).` : "Even a very large SIP can't fund this SWP: lower it or start later.")}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Scenarios">
          <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">What if markets are kinder or harsher</h2>
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full min-w-[440px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th scope="col" className="px-1 py-2 font-medium">Scenario</th>
                  <th scope="col" className="px-1 py-2 text-right font-medium">At SWP start</th>
                  <th scope="col" className="px-1 py-2 text-right font-medium">Lasts</th>
                  <th scope="col" className="px-1 py-2 text-right font-medium">Left (today&apos;s ₹)</th>
                </tr>
              </thead>
              <tbody>
                {scenarios.map(({ label, r }) => {
                  const ok = r.depletedAfterMonths === null;
                  const left = realValue(r.endValue, inf, total);
                  const t: Tone = !ok ? "red" : left >= realAtSwp * 0.5 ? "green" : "amber";
                  return (
                    <tr key={label} className="border-t border-row-border">
                      <td className="px-1 py-2 text-xs">{label}</td>
                      <td className="px-1 py-2 text-right tabular-nums">{compactInr(r.corpusAtSwp)}</td>
                      <td className={`px-1 py-2 text-right tabular-nums ${TONE_TEXT[t]}`}>
                        {TONE_DOT[t]} {ok ? `${plan.horizonYears} yrs+` : yearsText((r.depletedAfterMonths ?? 0) / 12)}
                      </td>
                      <td className="px-1 py-2 text-right tabular-nums">{compactInr(left)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[11px] text-muted">🟢 lasts with at least half the starting money left · 🟡 lasts, but much smaller · 🔴 runs out</p>
        </section>

        <section className="mj-wealth-card rounded-2xl border p-5 sm:p-6" aria-label="Power of the SIP raise">
          <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-gold-light">Power of the yearly SIP raise</h2>
          <div className="flex flex-col gap-3">
            {stepUps.map(({ s, r }) => {
              const max = Math.max(1, ...stepUps.map((x) => x.r.corpusAtSwp));
              const ok = r.depletedAfterMonths === null;
              return (
                <div key={s}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className={s === plan.stepUpPct ? "font-semibold text-gold-light" : ""}>
                      {s}% raise a year {s === plan.stepUpPct && "· yours"}
                    </span>
                    <span className="tabular-nums">
                      {compactInr(r.corpusAtSwp)} <span className="text-[11px]">{ok ? "🟢" : "🔴"}</span>
                    </span>
                  </div>
                  <div className="mf-bar mt-1.5">
                    <span style={{ width: `${(r.corpusAtSwp / max) * 100}%`, background: s === plan.stepUpPct ? "#c9a24a" : "#5fae69" }} />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-[11px] text-muted">Money when the SWP starts in {plan.growYears} years. 🟢 your SWP lasts · 🔴 it runs out.</p>
        </section>
      </div>

      <p className="px-1 text-[11px] leading-relaxed text-muted">
        Estimates from your own assumptions: SIP at the start of each month rising {plan.stepUpPct}% a year; {returnPct}% a year while growing{plan.returnPct === null ? " (from your XIRR, kept between 8% and 13%)" : ""} and {plan.swpReturnPct}% once withdrawing; SWP raised {inf}% a year. &ldquo;Odds&rdquo; run {mc.paths} random sequences of yearly returns with ±{volPct}% swings, so a bad decade early on shows up. Tax on the SWP is not taken out here (see the Withdrawal tab). Not investment advice.
      </p>
    </>
  );
}
