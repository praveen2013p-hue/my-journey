/**
 * Goal tracker maths. Uses the SIP Praveen is really paying now
 * (currentMonthlySip: the latest month's SIP, never an average that
 * includes lumpsums), unless a goal carries its own monthly figure.
 */
import { requiredMonthlySip } from "../personal-space/finance";
import { addMonths, monthsToTarget } from "../wealth-insights";

export type GoalStatus = "reached" | "ahead" | "on_track" | "behind" | "no_date";

export interface GoalInput {
  target: number;
  current: number;
  /** Monthly amount going in right now. */
  monthly: number;
  returnPct: number;
  /** yyyy-mm-dd, or null when the goal has no deadline. */
  targetDate: string | null;
  /** yyyy-mm-dd */
  today: string;
}

export interface GoalResult {
  pct: number;
  remaining: number;
  /** Months to reach the target at the current monthly amount (null = not within 80 years). */
  monthsAtPace: number | null;
  /** yyyy-mm the pace reaches the target. */
  reachMonth: string | null;
  monthsLeft: number | null;
  /** Monthly amount needed to hit the date; null without a date. */
  neededMonthly: number | null;
  /** neededMonthly - monthly (positive = shortfall). */
  shortfall: number | null;
  status: GoalStatus;
}

function monthsBetween(todayIso: string, targetIso: string): number {
  const [ty, tm, td] = todayIso.split("-").map(Number);
  const [gy, gm, gd] = targetIso.split("-").map(Number);
  return Math.max(0, (gy - ty) * 12 + (gm - tm) - (gd < td ? 1 : 0));
}

export function computeGoal(i: GoalInput): GoalResult {
  const target = Math.max(0, i.target);
  const current = Math.max(0, i.current);
  const pct = target > 0 ? Math.min(100, (current / target) * 100) : 0;
  const remaining = Math.max(0, target - current);
  const monthsAtPace = monthsToTarget(current, i.monthly, i.returnPct, target);
  const reachMonth = monthsAtPace != null ? addMonths(i.today, monthsAtPace) : null;

  if (current >= target && target > 0) {
    return { pct: 100, remaining: 0, monthsAtPace: 0, reachMonth: i.today.slice(0, 7), monthsLeft: null, neededMonthly: 0, shortfall: 0, status: "reached" };
  }
  if (!i.targetDate) {
    return { pct, remaining, monthsAtPace, reachMonth, monthsLeft: null, neededMonthly: null, shortfall: null, status: "no_date" };
  }
  const monthsLeft = monthsBetween(i.today, i.targetDate);
  const neededMonthly = requiredMonthlySip(target, current, i.returnPct, Math.max(1, monthsLeft));
  const shortfall = neededMonthly - i.monthly;
  let status: GoalStatus;
  if (monthsAtPace != null && monthsAtPace <= monthsLeft) {
    // A clear cushion (finishes a year or more early) counts as ahead.
    status = monthsLeft - monthsAtPace >= 12 ? "ahead" : "on_track";
  } else {
    status = "behind";
  }
  return { pct, remaining, monthsAtPace, reachMonth, monthsLeft, neededMonthly, shortfall, status };
}
