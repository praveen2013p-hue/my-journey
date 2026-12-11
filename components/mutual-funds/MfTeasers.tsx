"use client";

import { useMemo } from "react";
import { compactInr } from "@/lib/format-compact-inr";
import { perpetualSwp, runPlan } from "@/lib/mf-swp";
import { FundBasket, MoneyTank } from "./MfCartoons";
import { goToMfTab, type MfTabId } from "./MfTabs";
import { useMf } from "./mf-plan";
import { plannerInput } from "./MfPlanner";

function Teaser({ tab, eyebrow, title, body, art }: { tab: MfTabId; eyebrow: string; title: string; body: string; art: React.ReactNode }) {
  return (
    <button type="button" onClick={() => goToMfTab(tab)} className="mj-wealth-card mj-card-hover nps-rule-card group flex min-w-0 items-center gap-3 rounded-2xl border p-4 text-left">
      <div className="w-16 shrink-0 overflow-hidden">{art}</div>
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold-light">{eyebrow}</div>
        <div className="mt-0.5 truncate text-lg font-semibold tabular-nums">{title}</div>
        <div className="truncate text-xs text-muted">{body}</div>
      </div>
      <span className="text-muted transition-transform group-hover:translate-x-1" aria-hidden="true">→</span>
    </button>
  );
}

/** Three cards that summarise, and open, the Invested funds, Withdrawal and Planner tabs. */
export function MfTeasers() {
  const mf = useMf();
  const { base, plan, summary } = mf;
  const forever = useMemo(() => perpetualSwp(base.currentValue, plan.swpReturnPct, plan.inflationPct), [base.currentValue, plan.swpReturnPct, plan.inflationPct]);
  const journey = useMemo(() => runPlan(plannerInput(mf)), [mf]);
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      <Teaser
        tab="funds"
        eyebrow="Invested funds"
        title={summary.count ? `${summary.active} fund${summary.active === 1 ? "" : "s"} running` : "Add your funds"}
        body={summary.count ? `${compactInr(summary.monthlySip)}/mo SIP across them` : "Track each scheme, its SIP and live NAV"}
        art={<FundBasket count={summary.count || 3} />}
      />
      <Teaser
        tab="withdrawal"
        eyebrow="SWP you can do today"
        title={`${compactInr(forever)}/mo`}
        body="Rises with inflation, never runs out (estimate)"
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
