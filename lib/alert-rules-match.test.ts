import { describe, expect, it } from "vitest";
import { matchesAlertRule, matchingRuleNames, type RuleMatchable } from "./alert-rules-match";
import type { AlertRuleRow } from "./db/schema-types";

function row(overrides: Partial<RuleMatchable> = {}): RuleMatchable {
  return {
    market: "IN",
    signalType: "breakout",
    grade: "A",
    sector: "IT",
    industry: "Software",
    qualityScore: 80,
    volRatio: 2.5,
    mrs: 10,
    rsRating: 90,
    ...overrides,
  };
}

function rule(overrides: Partial<AlertRuleRow> = {}): AlertRuleRow {
  return {
    id: "r1",
    user_id: "u1",
    name: "Test rule",
    market: null,
    signal_type: null,
    grades: null,
    sector: null,
    industry: null,
    min_quality_score: null,
    min_vol_ratio: null,
    min_mrs: null,
    min_rs_rating: null,
    enabled: true,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("matchesAlertRule", () => {
  it("matches everything when every field is null (an 'any' rule)", () => {
    expect(matchesAlertRule(row(), rule())).toBe(true);
  });

  it("rejects on market mismatch", () => {
    expect(matchesAlertRule(row({ market: "US" }), rule({ market: "IN" }))).toBe(false);
  });

  it("rejects on signal_type mismatch", () => {
    expect(matchesAlertRule(row({ signalType: "pullback" }), rule({ signal_type: "breakout" }))).toBe(false);
  });

  it("rejects when grade isn't in the allowed list", () => {
    expect(matchesAlertRule(row({ grade: "C" }), rule({ grades: ["A", "B"] }))).toBe(false);
    expect(matchesAlertRule(row({ grade: "A" }), rule({ grades: ["A", "B"] }))).toBe(true);
  });

  it("rejects on sector/industry mismatch", () => {
    expect(matchesAlertRule(row({ sector: "Banking" }), rule({ sector: "IT" }))).toBe(false);
    expect(matchesAlertRule(row({ industry: "Hardware" }), rule({ industry: "Software" }))).toBe(false);
  });

  it("enforces min thresholds, treating null metrics as failing a set threshold", () => {
    expect(matchesAlertRule(row({ qualityScore: 70 }), rule({ min_quality_score: 75 }))).toBe(false);
    expect(matchesAlertRule(row({ qualityScore: 80 }), rule({ min_quality_score: 75 }))).toBe(true);
    expect(matchesAlertRule(row({ qualityScore: null }), rule({ min_quality_score: 75 }))).toBe(false);

    expect(matchesAlertRule(row({ volRatio: 1 }), rule({ min_vol_ratio: 1.5 }))).toBe(false);
    expect(matchesAlertRule(row({ mrs: -5 }), rule({ min_mrs: 0 }))).toBe(false);
    expect(matchesAlertRule(row({ rsRating: 50 }), rule({ min_rs_rating: 70 }))).toBe(false);
  });

  it("requires every non-null field to match (AND, not OR)", () => {
    const strict = rule({ market: "IN", grades: ["A"], min_quality_score: 75 });
    expect(matchesAlertRule(row(), strict)).toBe(true);
    expect(matchesAlertRule(row({ qualityScore: 50 }), strict)).toBe(false);
  });
});

describe("matchingRuleNames", () => {
  it("returns names of enabled matching rules only, skipping disabled ones even if they'd match", () => {
    const rules = [
      rule({ id: "a", name: "A-grade IN", market: "IN", grades: ["A"] }),
      rule({ id: "b", name: "Disabled but matching", enabled: false }),
      rule({ id: "c", name: "US only", market: "US" }),
    ];
    expect(matchingRuleNames(row(), rules)).toEqual(["A-grade IN"]);
  });
});
