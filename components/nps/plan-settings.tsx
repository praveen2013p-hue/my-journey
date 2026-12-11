"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { NpsSector } from "@/lib/nps-withdrawal";

/**
 * The planner's own assumptions (DECISIONS.md, "NPS redesign"): stored in
 * this browser's localStorage, never in the database - they are what-if
 * inputs, not records. Shared by the Overview, Growth, Withdrawals and
 * Planner tabs so one change (say, your birth month) updates all four.
 */
export interface NpsPlan {
  /** "yyyy-mm" or "" when not set. */
  birthMonth: string;
  sector: NpsSector;
  /** Age you plan to leave NPS (40-85). */
  exitAge: number;
  returnPct: number;
  /** Monthly contribution going forward; null = use the latest SIP. */
  monthly: number | null;
  stepUpPct: number;
  annuityRatePct: number;
  /** null = the most the rules allow. */
  lumpPct: number | null;
  slabPct: number;
  inflationPct: number;
  /** Share of each contribution that is your own money (employer money doesn't count for the 25%). */
  ownSharePct: number;
}

export const DEFAULT_PLAN: NpsPlan = {
  birthMonth: "",
  sector: "all_citizen",
  exitAge: 60,
  returnPct: 10,
  monthly: null,
  stepUpPct: 5,
  annuityRatePct: 6.5,
  lumpPct: null,
  slabPct: 30,
  inflationPct: 6,
  ownSharePct: 100,
};

const KEY = "mj.nps.plan";

const Ctx = createContext<{ plan: NpsPlan; setPlan: (patch: Partial<NpsPlan>) => void; loaded: boolean } | null>(null);

export function NpsPlanProvider({ children }: { children: ReactNode }) {
  const [plan, setPlanState] = useState<NpsPlan>(DEFAULT_PLAN);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setPlanState({ ...DEFAULT_PLAN, ...(JSON.parse(raw) as Partial<NpsPlan>) });
      }
    } catch {
      // unreadable / private window - keep defaults
    }
    setLoaded(true);
  }, []);

  const setPlan = useCallback((patch: Partial<NpsPlan>) => {
    setPlanState((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const value = useMemo(() => ({ plan, setPlan, loaded }), [plan, setPlan, loaded]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useNpsPlan() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useNpsPlan outside NpsPlanProvider");
  return v;
}

/** "yyyy-mm" -> "yyyy-mm-01", or null. */
export function birthMonthIso(plan: NpsPlan): string | null {
  return /^\d{4}-\d{2}$/.test(plan.birthMonth) ? `${plan.birthMonth}-01` : null;
}
