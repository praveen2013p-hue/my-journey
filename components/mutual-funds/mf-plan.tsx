"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { MutualFundHoldingRow } from "@/lib/db/schema-types";
import { summariseHoldings, type HoldingsSummary } from "@/lib/mf-holdings";
import { ALL_EQUITY, mixVolatility, unitize, type MonthlyRecord, type TaxMix, type Unitized } from "@/lib/mf-swp";

/**
 * Withdrawal and Planner assumptions (DECISIONS.md, "Mutual Funds
 * redesign"): what-if inputs, so they live in this browser's localStorage
 * per family profile, never in the database. null = "use the suggestion"
 * (your XIRR, your latest SIP, the mix of your funds).
 */
export interface MfPlan {
  returnPct: number | null;
  swpReturnPct: number;
  inflationPct: number;
  horizonYears: number;
  slabPct: number;
  volPct: number | null;
  /** Withdrawal tab "try an amount", per month; null = the for-ever amount. */
  swpMonthly: number | null;
  /** Planner: SIP per month from now; null = latest SIP. */
  sipMonthly: number | null;
  stepUpPct: number;
  growYears: number;
  /** Planner: SWP wanted per month, in today's money; null = suggested. */
  swpToday: number | null;
}

export const DEFAULT_MF_PLAN: MfPlan = {
  returnPct: null,
  swpReturnPct: 9,
  inflationPct: 6,
  horizonYears: 30,
  slabPct: 30,
  volPct: null,
  swpMonthly: null,
  sipMonthly: null,
  stepUpPct: 10,
  growYears: 10,
  swpToday: null,
};

export interface MfBase {
  profileId: string;
  profileName: string;
  currentValue: number;
  /** Latest entry's month, yyyy-mm-01. */
  asOf: string;
  firstMonth: string;
  latestSip: number;
  xirrPct: number | null;
  totalInvested: number;
  gainAbs: number;
  gainPct: number | null;
  records: MonthlyRecord[];
}

interface Derived {
  plan: MfPlan;
  setPlan: (patch: Partial<MfPlan>) => void;
  base: MfBase;
  holdings: MutualFundHoldingRow[];
  summary: HoldingsSummary;
  unitized: Unitized;
  /** Fund mix used for tax and volatility: from your funds, else all equity. */
  mix: TaxMix;
  mixFromFunds: boolean;
  /** Growth-phase return: your choice, else your XIRR kept between 8% and 13%. */
  returnPct: number;
  volPct: number;
}

const Ctx = createContext<Derived | null>(null);

export function suggestedReturn(xirrPct: number | null): number {
  return Math.round(Math.min(13, Math.max(8, xirrPct ?? 11)) * 2) / 2;
}

export function MfPlanProvider({ base, holdings, children }: { base: MfBase; holdings: MutualFundHoldingRow[]; children: ReactNode }) {
  const key = `mj.mf.plan.${base.profileId}`;
  const [plan, setPlanState] = useState<MfPlan>(DEFAULT_MF_PLAN);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPlanState(raw ? { ...DEFAULT_MF_PLAN, ...(JSON.parse(raw) as Partial<MfPlan>) } : DEFAULT_MF_PLAN);
    } catch {
      // unreadable / private window - keep defaults
    }
  }, [key]);

  const setPlan = useCallback(
    (patch: Partial<MfPlan>) => {
      setPlanState((prev) => {
        const next = { ...prev, ...patch };
        try {
          window.localStorage.setItem(key, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [key],
  );

  const unitized = useMemo(() => unitize(base.records), [base.records]);
  const summary = useMemo(() => summariseHoldings(holdings), [holdings]);

  const value = useMemo<Derived>(() => {
    const mix = summary.hasMix ? summary.mix : ALL_EQUITY;
    return {
      plan,
      setPlan,
      base,
      holdings,
      summary,
      unitized,
      mix,
      mixFromFunds: summary.hasMix,
      returnPct: plan.returnPct ?? suggestedReturn(base.xirrPct),
      volPct: plan.volPct ?? mixVolatility(mix),
    };
  }, [plan, setPlan, base, holdings, summary, unitized]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMf() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useMf outside MfPlanProvider");
  return v;
}
