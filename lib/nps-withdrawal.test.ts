import { describe, expect, it } from "vitest";
import type { NpsEntryRow } from "./db/schema-types";
import {
  LAKH,
  ageInMonth,
  exitRule,
  inTodaysMoney,
  isNormalExit,
  partialLimitsByMonth,
  partialWithdrawalStatus,
  plantGrowth,
  projectNps,
  splitAtExit,
} from "./nps-withdrawal";

function entry(month: string, amount_added: number, extra: Partial<NpsEntryRow> = {}): NpsEntryRow {
  return {
    id: month,
    user_id: "u",
    month,
    amount_added,
    sip_amount: amount_added,
    lumpsum_amount: 0,
    stp_amount: 0,
    other_amount: 0,
    withdrawal: 0,
    planned_amount: null,
    current_value: 0,
    notes: null,
    negative_amount_note: null,
    created_at: "",
    updated_at: "",
    ...extra,
  };
}

describe("exitRule (PFRDA Dec 2025 amendment)", () => {
  it("non-government normal exit above 12 lakh: 80/20", () => {
    const r = exitRule(50 * LAKH, "all_citizen", true);
    expect(r.maxLumpPct).toBe(80);
    expect(r.minAnnuityPct).toBe(20);
  });
  it("government normal exit stays 60/40", () => {
    expect(exitRule(50 * LAKH, "government", true).maxLumpPct).toBe(60);
  });
  it("8 lakh or less: all of it", () => {
    expect(exitRule(8 * LAKH, "corporate", true).fullLumpAllowed).toBe(true);
  });
  it("8-12 lakh: 6 lakh now + SUR option", () => {
    const r = exitRule(10 * LAKH, "corporate", true);
    expect(r.band).toBe("mid");
    expect(r.surUpfront).toBe(6 * LAKH);
  });
  it("premature exit: 20/80, or all of it up to 5 lakh", () => {
    expect(exitRule(20 * LAKH, "all_citizen", false).maxLumpPct).toBe(20);
    expect(exitRule(5 * LAKH, "all_citizen", false).fullLumpAllowed).toBe(true);
  });
});

describe("isNormalExit", () => {
  it("60+ is always normal", () => expect(isNormalExit("corporate", 60, 2)).toBe(true));
  it("All Citizen after 15 years counts as normal", () => {
    expect(isNormalExit("all_citizen", 45, 15)).toBe(true);
    expect(isNormalExit("all_citizen", 45, 14)).toBe(false);
  });
});

describe("splitAtExit", () => {
  it("taxes only the cash above 60% and clamps to the rule", () => {
    const rule = exitRule(100 * LAKH, "all_citizen", true);
    const s = splitAtExit(100 * LAKH, rule, 95, 6, 30);
    expect(s.lumpPct).toBe(80);
    expect(s.lumpSum).toBe(80 * LAKH);
    expect(s.taxFreeLump).toBe(60 * LAKH);
    expect(s.taxableLump).toBe(20 * LAKH);
    expect(s.lumpTax).toBeCloseTo(20 * LAKH * 0.3 * 1.04);
    expect(s.monthlyPension).toBeCloseTo((20 * LAKH * 0.06) / 12);
  });
});

describe("projectNps", () => {
  it("no contributions, 12% a year doubles in ~6 years", () => {
    const p = projectNps({ corpus: 100, monthly: 0, stepUpPct: 0, returnPct: 12, months: 72, age: 30 });
    expect(p.finalValue).toBeCloseTo(100 * 1.12 ** 6, 6);
    expect(p.points.at(-1)?.age).toBe(36);
  });
  it("0% return just adds up contributions", () => {
    const p = projectNps({ corpus: 0, monthly: 1000, stepUpPct: 10, returnPct: 0, months: 24, age: null });
    expect(p.finalValue).toBeCloseTo(12000 + 13200);
  });
  it("today's money", () => expect(inTodaysMoney(110, 10, 1)).toBeCloseTo(100));
});

describe("partial withdrawals", () => {
  const months = Array.from({ length: 24 }, (_, i) => `${2024 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}-01`);
  const base = months.map((m) => entry(m, 10000));

  it("first one: 25% of all own contributions, 4 left", () => {
    const s = partialWithdrawalStatus(base, "2025-12-01", 100, () => 40);
    expect(s.limit).toBe(60000);
    expect(s.remaining).toBe(4);
    expect(s.allowedNow).toBe(true);
  });
  it("employer share doesn't count", () => {
    expect(partialWithdrawalStatus(base, "2025-12-01", 50, () => 40).limit).toBe(30000);
  });
  it("after one: needs 4 years and counts only money since then", () => {
    const withOne = base.map((e) => (e.month === "2024-12-01" ? { ...e, withdrawal: 20000, withdrawal_kind: "partial" as const } : e));
    const s = partialWithdrawalStatus(withOne, "2025-12-01", 100, () => 40);
    expect(s.usedBefore60).toBe(1);
    expect(s.ownSinceLast).toBe(120000);
    expect(s.allowedNow).toBe(false);
    expect(s.nextAllowedMonth).toBe("2028-12-01");
    expect(partialLimitsByMonth(withOne, 100).get("2024-12-01")).toBe(30000);
  });
  it("other withdrawal types don't use up a partial", () => {
    const tier2 = base.map((e) => (e.month === "2024-12-01" ? { ...e, withdrawal: 20000, withdrawal_kind: "tier2" as const } : e));
    expect(partialWithdrawalStatus(tier2, "2025-12-01", 100, () => 40).usedBefore60).toBe(0);
  });
  it("after 60: no count limit, 3-year gap", () => {
    const withOne = base.map((e) => (e.month === "2024-12-01" ? { ...e, withdrawal: 1, withdrawal_kind: "partial" as const } : e));
    const s = partialWithdrawalStatus(withOne, "2025-12-01", 100, () => 61);
    expect(s.remaining).toBeNull();
    expect(s.nextAllowedMonth).toBe("2027-12-01");
  });
  it("age from birth month", () => {
    expect(ageInMonth("1990-06-01", "2026-05-01")).toBe(35);
    expect(ageInMonth("1990-06-01", "2026-06-01")).toBe(36);
    expect(ageInMonth(null, "2026-06-01")).toBeNull();
  });
});

describe("plantGrowth (Overview sapling)", () => {
  const months = (n: number, amt = 5000) => Array.from({ length: n }, (_, i) => entry(`${2020 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}-01`, amt));
  it("seed with nothing", () => {
    const p = plantGrowth([], null);
    expect(p.steps).toBe(0);
    expect(p.stage).toBe("seed");
    expect(p.fruits).toBe(0);
  });
  it("one leaf per regular month, fruit per 5% gain", () => {
    const p = plantGrowth(months(24), 48.7);
    expect(p.steps).toBe(24);
    expect(p.stage).toBe("sapling");
    expect(p.fruits).toBe(9);
    expect(p.grewThisMonth).toBe(true);
  });
  it("a big month grows at most 2 leaves, a withdrawal drops one", () => {
    const e = months(12);
    e[5] = { ...e[5], amount_added: 50000 };
    e[8] = { ...e[8], withdrawal: 1000 };
    expect(plantGrowth(e, 0).steps).toBe(12);
  });
  it("no fruit on a loss, capped at 16", () => {
    expect(plantGrowth(months(3), -4).fruits).toBe(0);
    expect(plantGrowth(months(3), 400).fruits).toBe(16);
  });
});
