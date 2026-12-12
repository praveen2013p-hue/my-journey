"use client";

import { useMemo } from "react";
import { compactInr } from "@/lib/format-compact-inr";
import { runPlan } from "@/lib/mf-swp";
import { MoneyTank } from "./MfCartoons";
import { goToMfTab, type MfTabId } from "./MfTabs";
import { useMf } from "./mf-plan";
import { plannerInput } from "./MfPlanner";

function Teaser({ tab, eyebrow, title, body, art }: { tab: MfTabId; eyebrow: string; title: string; body: string; art: React.ReactNode }) {
  return (
    <button type="button" onClick={() => goToMfTab(tab)} className="mj-wealth-card mj-card-hover nps-rule-card group flex min-w-0 items-center gap-3 rounded-2xl border p-4 text-left">
      <div className="w-16 shrink-0 overflow-hidden">{art}</div>
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-semibold uppercase tracking-[0.22em] text-gold-light">{eyebrow}</div>
        <div className="mt-0.5 truncate text-lg font-semibold tabular-nums">{title}</div>
        <div className="truncate text-xs text-muted">{body}</div>
      </div>
      <span className="text-muted transition-transform group-hover:translate-x-1" aria-hidden="true">→</span>
    </button>
  );
}

/** Two cards that summarise, and open, the Withdrawal and Planner tabs. */
export function MfTeasers() {
  const mf = useMf();
  const { base, plan } = mf;
  const corpus = plan.swpCorpus ?? base.currentValue;
  const monthly = plan.swpMonthly ?? Math.round((corpus * 0.04) / 12 / 500) * 500;
  const swp = useMemo(
    () => runPlan({ corpus, sip: 0, sipStepUpPct: 0, growYears: 0, swpMonthly: monthly, swpStepUpPct: 0, swpYears: plan.swpYears, returnPct: plan.swpReturnPct, swpReturnPct: plan.swpReturnPct }),
    [corpus, monthly, plan.swpYears, plan.swpReturnPct],
  );
  const journey = useMemo(() => runPlan(plannerInput(mf)), [mf]);
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <Teaser
        tab="withdrawal"
        eyebrow="SWP calculator"
        title={`${compactInr(monthly)}/mo`}
        body={swp.depletedAfterMonths === null ? `🟢 ${compactInr(swp.endValue)} left after ${plan.swpYears} yrs at ${plan.swpReturnPct}%` : `🔴 Runs out in ${Math.round(swp.depletedAfterMonths / 12)} yrs`}
        art={<MoneyTank level={0.7} />}
      />
      <Teaser
        tab="planner"
        eyebrow={`In ${plan.growYears} years`}
        title={compactInr(journey.corpusAtSwp)}
        body={journey.depletedAfterMonths === null ? "🟢 Planned SWP lasts the full plan" : `🔴 Planned SWP runs out in ${Math.round(journey.depletedAfterMonths / 12)} yrs`}
        art={<MoneyTank level={0.9} sipIn outflow={false} />}
      />
    </div>
  );
}
