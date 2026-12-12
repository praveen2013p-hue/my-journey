"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

/**
 * Withdrawal and Planner assumptions (DECISIONS.md, "Mutual Funds
 * redesign"): what-if inputs, so they live in this browser's localStorage
 * per family profile, never in the database. null = "use the suggestion"
 * (your XIRR, your latest SIP).
 */
export interface MfPlan {
  returnPct: number | null;
  swpReturnPct: number;
  inflationPct: number;
  horizonYears: number;
  /** Withdrawal calculator: starting amount; null = today's value. */
  swpCorpus: number | null;
  /** Withdrawal calculator: years. */
  swpYears: number;
  volPct: number | null;
  /** Withdrawal calculator: SWP per month; null = 4% of the value a year. */
  swpMonthly: number | null;
  /** Planner: SIP per month from now; null = latest SIP. */
  sipMonthly: number | null;
  stepUpPct: number;
  growYears: number;
  /** Planner: SWP wanted per month, in today's money; null = suggested. */
  swpToday: number | null;
  /** Withdrawal calculator: start from a family portfolio, or plain numbers. */
  swpMode: "portfolio" | "plain";
  /** Withdrawal calculator: whose portfolio (profile id); null = this page's profile. */
  swpSourceId: string | null;
  /** Plain calculator: its own amount and withdrawal, so switching back and forth keeps both. */
  swpPlainCorpus: number;
  swpPlainMonthly: number;
  /** Withdrawal calculator: inflation used for "today's money". */
  swpInflationPct: number;
  /** Withdrawal calculator: raise the withdrawal by inflation every year. */
  swpStepUp: boolean;
}

export const DEFAULT_MF_PLAN: MfPlan = {
  returnPct: null,
  swpReturnPct: 9,
  inflationPct: 6,
  horizonYears: 30,
  swpCorpus: null,
  swpYears: 20,
  volPct: null,
  swpMonthly: null,
  sipMonthly: null,
  stepUpPct: 10,
  growYears: 10,
  swpToday: null,
  swpMode: "portfolio",
  swpSourceId: null,
  swpPlainCorpus: 500000,
  swpPlainMonthly: 10000,
  swpInflationPct: 6,
  swpStepUp: false,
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
}

interface Derived {
  plan: MfPlan;
  setPlan: (patch: Partial<MfPlan>) => void;
  base: MfBase;
  /** Growth-phase return: your choice, else your XIRR kept between 8% and 13%. */
  returnPct: number;
  volPct: number;
}

/** Typical yearly swing of an equity mutual fund portfolio, used for the Planner's odds. */
const EQUITY_VOL_PCT = 16;

const Ctx = createContext<Derived | null>(null);

export function suggestedReturn(xirrPct: number | null): number {
  return Math.round(Math.min(13, Math.max(8, xirrPct ?? 11)) * 2) / 2;
}

export function MfPlanProvider({ base, children }: { base: MfBase; children: ReactNode }) {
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

  const value = useMemo<Derived>(
    () => ({
      plan,
      setPlan,
      base,
      returnPct: plan.returnPct ?? suggestedReturn(base.xirrPct),
      volPct: plan.volPct ?? EQUITY_VOL_PCT,
    }),
    [plan, setPlan, base],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMf() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useMf outside MfPlanProvider");
  return v;
}
