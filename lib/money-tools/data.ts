/**
 * Everything the Money Tools page and its PDF/Excel reports need, read once
 * and worked out on the server so both show the same numbers.
 */
import { listVaultItems } from "../db/vault-items";
import { listMutualFundProfiles } from "../db/mutual-fund-profiles";
import { listMutualFundEntriesByProfile } from "../db/mutual-funds";
import { listMoneyGoals, listMoneyReminders } from "../db/money-tools";
import { listTradeExecutions } from "../db/trade-executions";
import type { MoneyGoalRow, MoneyReminderRow, VaultItemRow } from "../db/schema-types";
import { matchFifoLots, type ClosedLot } from "../fifo";
import { buildMutualFundView } from "../mutual-fund-stats";
import { currentMonthlySip } from "../wealth-insights";
import { computeGoal, type GoalResult } from "./goals";
import { daysBetween, nextDue, urgency, type ReminderFrequency, type Urgency } from "./reminders";
import { buildTaxSummary, type TaxYear } from "./tax";

export interface McProfile {
  id: string;
  name: string;
  currentValue: number;
  /** The SIP running now (latest month's SIP), 0 when none. */
  sip: number;
  asOf: string;
  xirrPct: number | null;
}

export interface GoalView {
  goal: MoneyGoalRow;
  current: number;
  monthly: number;
  /** True when the goal plans with its own monthly figure rather than the real SIP. */
  ownMonthly: boolean;
  sourceLabel: string;
  result: GoalResult;
}

export interface ReminderView {
  /** "own" reminders can be deleted; "vault" ones come from the Family Vault. */
  origin: "own" | "vault";
  id: string;
  kind: string;
  title: string;
  amount: number | null;
  frequency: ReminderFrequency;
  dueDate: string;
  daysAway: number;
  urgency: Urgency;
  note: string | null;
}

export interface MoneyToolsData {
  today: string;
  profiles: McProfile[];
  goalsAvailable: boolean;
  goals: GoalView[];
  remindersAvailable: boolean;
  reminders: ReminderView[];
  tax: TaxYear[];
  /** True when there are no trades or withdrawals at all. */
  taxEmpty: boolean;
  /** Closed trades behind the tax summary (used by the Excel report only). */
  lots: { in: ClosedLot[]; us: ClosedLot[] };
}

export function todayIst(now = new Date()): string {
  const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
  return ist.toISOString().slice(0, 10);
}

const VAULT_KIND: Record<VaultItemRow["category"], string> = { insurance: "insurance", loan: "emi", bank_account: "other" };

function vaultReminders(items: VaultItemRow[], today: string): ReminderView[] {
  const out: ReminderView[] = [];
  for (const it of items) {
    if (!it.due_date) continue;
    if (it.category === "bank_account" && it.sub_kind !== "fixed_deposit" && it.sub_kind !== "recurring_deposit") continue;
    const recurring = it.frequency && it.frequency !== "one_time";
    const frequency: ReminderFrequency = recurring ? (it.frequency as ReminderFrequency) : "one_time";
    let due = nextDue({ frequency, day_of_month: null, due_date: it.due_date }, today);
    let note: string | null = null;
    if (!due) {
      due = it.due_date; // one-off date already passed: show as overdue
      note = "Date has passed. Update it in the Family Vault.";
    } else if (recurring && it.due_date < today) {
      note = "Next date worked out from your last saved one.";
    }
    const what = it.category === "insurance" ? "Premium" : it.category === "loan" ? "EMI" : "Maturity";
    const daysAway = daysBetween(today, due);
    out.push({
      origin: "vault", id: `vault-${it.id}`, kind: VAULT_KIND[it.category], title: `${what}: ${it.title}`,
      amount: it.category === "bank_account" ? it.amount_primary : it.amount_secondary,
      frequency, dueDate: due, daysAway, urgency: urgency(daysAway, 7), note,
    });
  }
  return out;
}

function ownReminders(rows: MoneyReminderRow[], today: string): ReminderView[] {
  const out: ReminderView[] = [];
  for (const r of rows) {
    if (!r.active) continue;
    const due = nextDue(r, today);
    if (!due) continue;
    const daysAway = daysBetween(today, due);
    out.push({
      origin: "own", id: r.id, kind: r.kind, title: r.title, amount: r.amount, frequency: r.frequency,
      dueDate: due, daysAway, urgency: urgency(daysAway, r.remind_days_before), note: null,
    });
  }
  return out;
}

export async function getMoneyToolsData(userId: string, now = new Date()): Promise<MoneyToolsData> {
  const today = todayIst(now);
  const [profileRows, entriesByProfile, goalsList, remindersList, vaultItems, execIn, execUs] = await Promise.all([
    listMutualFundProfiles(userId),
    listMutualFundEntriesByProfile(userId),
    listMoneyGoals(userId),
    listMoneyReminders(userId),
    listVaultItems().catch(() => [] as VaultItemRow[]),
    listTradeExecutions(userId, "IN"),
    listTradeExecutions(userId, "US"),
  ]);

  const profiles: McProfile[] = [];
  const mfMonths: Array<{ month: string; withdrawal: number; current_value: number; cumulativeInvested: number }> = [];
  for (const p of profileRows) {
    const entries = entriesByProfile.get(p.id) ?? [];
    if (entries.length === 0) continue;
    const view = buildMutualFundView(entries);
    profiles.push({
      id: p.id, name: p.name, currentValue: view.dashboard.currentValue ?? 0, sip: currentMonthlySip(entries),
      asOf: view.dashboard.latestMonth ?? "", xirrPct: view.dashboard.xirrPct,
    });
    for (const r of view.rows) {
      mfMonths.push({ month: r.entry.month, withdrawal: r.entry.withdrawal, current_value: r.entry.current_value, cumulativeInvested: r.cumulativeInvested });
    }
  }

  const goals: GoalView[] = goalsList.rows.map((goal) => {
    let current = 0;
    let monthly = 0;
    let sourceLabel = "Saved by hand";
    if (goal.source === "manual") {
      current = goal.manual_amount ?? 0;
    } else if (goal.source.startsWith("mf:")) {
      const p = profiles.find((x) => x.id === goal.source.slice(3));
      current = p?.currentValue ?? 0;
      monthly = p?.sip ?? 0;
      sourceLabel = p ? `${p.name}'s mutual funds` : "Mutual funds";
    } else {
      current = profiles.reduce((s, p) => s + p.currentValue, 0);
      monthly = profiles.reduce((s, p) => s + p.sip, 0);
      sourceLabel = "All family mutual funds";
    }
    const ownMonthly = goal.monthly_override != null;
    if (ownMonthly) monthly = goal.monthly_override as number;
    const result = computeGoal({
      target: goal.target_amount, current, monthly, returnPct: goal.expected_return, targetDate: goal.target_date, today,
    });
    return { goal, current, monthly, ownMonthly, sourceLabel, result };
  });

  const reminders = [...ownReminders(remindersList.rows, today), ...vaultReminders(vaultItems, today)].sort(
    (a, b) => a.daysAway - b.daysAway,
  );

  const lotsIn = matchFifoLots(execIn).closedLots;
  const lotsUs = matchFifoLots(execUs).closedLots;
  const tax = buildTaxSummary(lotsIn, lotsUs, mfMonths);

  return {
    today, profiles, goalsAvailable: goalsList.available, goals,
    remindersAvailable: remindersList.available, reminders, tax,
    lots: { in: lotsIn, us: lotsUs },
    taxEmpty: lotsIn.length === 0 && lotsUs.length === 0 && mfMonths.every((m) => !(m.withdrawal > 0)),
  };
}
