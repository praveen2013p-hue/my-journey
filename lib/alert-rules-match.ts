/**
 * Pure matching logic for saved alert rules (lib/db/alert-rules.ts) - kept
 * separate from the DB layer so it can run client-side too (BreakoutsTable
 * highlights matching rows without a round trip) and be unit tested in
 * isolation. A rule field of null means "any" for that field; every
 * non-null field must match/clear its threshold for the rule to match.
 */

import type { AlertRuleRow, Grade, Market, SignalType } from "./db/schema-types";

/** The subset of a Breakouts/Pullbacks row a rule can filter on - rsRating is computed at read time (lib/rs-rating.ts), not stored on AlertRow, so this is its own shape rather than reusing AlertRow directly. */
export interface RuleMatchable {
  market: Market;
  signalType: SignalType;
  grade: Grade;
  sector: string | null;
  industry: string | null;
  qualityScore: number | null;
  volRatio: number | null;
  mrs: number | null;
  rsRating: number | null;
}

export function matchesAlertRule(item: RuleMatchable, rule: AlertRuleRow): boolean {
  if (rule.market !== null && item.market !== rule.market) return false;
  if (rule.signal_type !== null && item.signalType !== rule.signal_type) return false;
  if (rule.grades !== null && rule.grades.length > 0 && !rule.grades.includes(item.grade)) return false;
  if (rule.sector !== null && item.sector !== rule.sector) return false;
  if (rule.industry !== null && item.industry !== rule.industry) return false;
  if (rule.min_quality_score !== null && (item.qualityScore === null || item.qualityScore < rule.min_quality_score)) {
    return false;
  }
  if (rule.min_vol_ratio !== null && (item.volRatio === null || item.volRatio < rule.min_vol_ratio)) return false;
  if (rule.min_mrs !== null && (item.mrs === null || item.mrs < rule.min_mrs)) return false;
  if (rule.min_rs_rating !== null && (item.rsRating === null || item.rsRating < rule.min_rs_rating)) return false;
  return true;
}

/** Names of every enabled rule a row matches, for the "Matches: ..." badge - disabled rules never produce a badge. */
export function matchingRuleNames(item: RuleMatchable, rules: AlertRuleRow[]): string[] {
  return rules.filter((r) => r.enabled && matchesAlertRule(item, r)).map((r) => r.name);
}
