"use client";

import { compactInr } from "@/lib/format-compact-inr";
import type { NpsEntryRow } from "@/lib/db/schema-types";
import { monthLabel } from "@/lib/month-utils";
import { MoneyTree, RuleIcon } from "./Cartoons";
import { goToNpsTab, type NpsTabId } from "./NpsTabs";
import { useNpsPlan } from "./plan-settings";
import { usePlanMath, type PlanBase } from "./use-plan-math";

function Teaser({ tab, eyebrow, title, body, art }: { tab: NpsTabId; eyebrow: string; title: string; body: string; art: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => goToNpsTab(tab)}
      className="mj-wealth-card mj-card-hover nps-rule-card group flex min-w-0 items-center gap-3 rounded-2xl border p-4 text-left"
    >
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

/** Three cards that summarise - and open - the Growth, Withdrawals and Planner tabs. */
export function OverviewTeasers({ base, entries }: { base: PlanBase; entries: NpsEntryRow[] }) {
  const { plan } = useNpsPlan();
  const m = usePlanMath(base, plan, entries);
  const p = m.partial;
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      <Teaser
        tab="growth"
        eyebrow="Growth"
        title={`${compactInr(m.projection.finalValue)} at ${m.exitAge}`}
        body={`Estimate: ${plan.returnPct}% a year, ${compactInr(m.monthly)}/mo`}
        art={<MoneyTree progress={base.currentValue / Math.max(1, m.projection.finalValue)} />}
      />
      <Teaser
        tab="withdrawals"
        eyebrow="Partial withdrawal"
        title={p.allowedNow ? `Up to ${compactInr(p.limit)} now` : p.nextAllowedMonth ? `From ${monthLabel(p.nextAllowedMonth)}` : "Not available"}
        body={p.allowedNow ? `Tax-free · ${p.remaining === null ? "no limit after 60" : `${p.remaining} of 4 left`}` : (p.blockedBy ?? "")}
        art={<RuleIcon name="house" />}
      />
      <Teaser
        tab="planner"
        eyebrow="Pension at exit"
        title={`${compactInr(m.split.monthlyPension)}/mo`}
        body={`Estimate, + ${compactInr(m.split.lumpSum)} cash at ${m.exitAge}`}
        art={<RuleIcon name="umbrella" />}
      />
    </div>
  );
}
