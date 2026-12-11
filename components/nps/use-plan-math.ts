"use client";

import { useMemo } from "react";
import type { NpsEntryRow } from "@/lib/db/schema-types";
import {
  ageInMonth,
  exitRule,
  isNormalExit,
  partialWithdrawalStatus,
  projectNps,
  splitAtExit,
  yearsBetween,
} from "@/lib/nps-withdrawal";
import { birthMonthIso, type NpsPlan } from "./plan-settings";

export interface PlanBase {
  currentValue: number;
  /** Latest entry's month, "yyyy-mm-01". */
  asOf: string;
  /** First entry's month - when NPS started (for the 15-year rule). */
  firstMonth: string;
  latestSip: number;
}

/** Age used when no birth month is set - planner shows a nudge to set it. */
export const FALLBACK_AGE = 35;

/**
 * Everything the tabs derive from the plan: age, projected corpus at the
 * chosen exit age, which exit rule applies, the cash / pension split and
 * where partial withdrawals stand.
 */
export function usePlanMath(base: PlanBase, plan: NpsPlan, entries: NpsEntryRow[], exitAgeOverride?: number) {
  return useMemo(() => computePlan(base, plan, entries, exitAgeOverride), [base, plan, entries, exitAgeOverride]);
}

export type PlanMath = ReturnType<typeof computePlan>;

export function computePlan(base: PlanBase, plan: NpsPlan, entries: NpsEntryRow[], exitAgeOverride?: number) {
  {
    const birth = birthMonthIso(plan);
    const ageNow = ageInMonth(birth, base.asOf) ?? FALLBACK_AGE;
    const exitAge = Math.max(ageNow, exitAgeOverride ?? plan.exitAge);
    const months = Math.max(0, (exitAge - ageNow) * 12);
    const monthly = plan.monthly ?? base.latestSip;
    const projection = projectNps({
      corpus: base.currentValue,
      monthly,
      stepUpPct: plan.stepUpPct,
      returnPct: plan.returnPct,
      months,
      age: ageNow,
    });
    const yearsInNpsAtExit = yearsBetween(base.firstMonth, base.asOf) + (exitAge - ageNow);
    const normal = isNormalExit(plan.sector, exitAge, yearsInNpsAtExit, plan.exitAge);
    const rule = exitRule(projection.finalValue, plan.sector, normal);
    const lumpWanted = plan.lumpPct ?? rule.maxLumpPct;
    const split = splitAtExit(projection.finalValue, rule, lumpWanted, plan.annuityRatePct, plan.slabPct);
    const ageAt = (m: string) => {
      const a = ageInMonth(birth, m);
      if (a !== null) return a;
      return FALLBACK_AGE - yearsBetween(m, base.asOf);
    };
    const partial = partialWithdrawalStatus(entries, base.asOf, plan.ownSharePct, ageAt);
    return { birthKnown: birth !== null, ageNow, exitAge, monthly, projection, normal, rule, split, partial, yearsToExit: exitAge - ageNow };
  }
}
