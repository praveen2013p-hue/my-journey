import { describe, expect, it } from "vitest";
import {
  addMonths,
  buildPfLedger,
  fyLabel,
  fyOf,
  parsePfEntryInput,
  parsePfRatesInput,
  pfNetWorth,
  projectPf,
  rateForFy,
} from "./provident-fund";

type E = Parameters<typeof buildPfLedger>[0][number];
const c = (month: string, employee: number, employer: number): E => ({ month, kind: "contribution", employee_amount: employee, employer_amount: employer, withdrawal_amount: 0 });
const w = (month: string, amount: number): E => ({ month, kind: "withdrawal", employee_amount: 0, employer_amount: 0, withdrawal_amount: amount });
const o = (month: string, employee: number, employer: number): E => ({ month, kind: "opening_balance", employee_amount: employee, employer_amount: employer, withdrawal_amount: 0 });

/** Twelve months of the same contribution, April to March of fy. */
function fullYear(fy: number, employee: number, employer: number): E[] {
  return Array.from({ length: 12 }, (_, i) => c(addMonths(`${fy}-04-01`, i), employee, employer));
}

describe("financial year helpers", () => {
  it("puts Jan-Mar in the previous year's FY", () => {
    expect(fyOf("2026-03-01")).toBe(2025);
    expect(fyOf("2026-04-01")).toBe(2026);
    expect(fyLabel(2025)).toBe("FY 2025-26");
    expect(fyLabel(2099)).toBe("FY 2099-00");
  });

  it("adds months across years", () => {
    expect(addMonths("2025-11-01", 3)).toBe("2026-02-01");
    expect(addMonths("2026-01-01", -1)).toBe("2025-12-01");
  });

  it("uses the user's rate, then EPFO's, then the latest as expected", () => {
    expect(rateForFy(2023, {})).toEqual({ rate: 8.25, source: "epfo" });
    expect(rateForFy(2021, {})).toEqual({ rate: 8.1, source: "epfo" });
    expect(rateForFy(2023, { 2023: 8 })).toEqual({ rate: 8, source: "yours" });
    expect(rateForFy(2030, {})).toEqual({ rate: 8.25, source: "expected" });
  });
});

describe("buildPfLedger", () => {
  it("is empty with no entries", () => {
    const l = buildPfLedger([], {}, "2026-12-01");
    expect(l.months).toEqual([]);
    expect(l.totals.value).toBe(0);
  });

  it("matches the classic EPF worked example: 12 equal months earn on 78 month-instalments", () => {
    // 1,000 + 1,000 a month at 12%: contribution k (k=1..12) earns for 12-k months.
    // Interest = 2,000 × 1% × (0+1+...+11) = 2,000 × 0.01 × 66 = 1,320.
    const l = buildPfLedger(fullYear(2024, 1000, 1000), { 2024: 12 }, "2025-03-01");
    expect(l.months).toHaveLength(12);
    expect(l.months[0].interest).toBe(0);
    expect(l.months[1].interest).toBe(20);
    expect(l.years[0].interest).toBe(1320);
    expect(l.months[11].credited).toBe(1320);
    expect(l.totals.value).toBe(24000 + 1320);
    expect(l.months[11].balance).toBe(25320);
    expect(l.totals.interestFySoFar).toBe(0);
  });

  it("keeps interest as 'earned so far' until March, then adds it to the balance", () => {
    const l = buildPfLedger([o("2024-04-01", 60000, 40000)], { 2024: 12 }, "2025-04-01");
    const sep = l.months.find((m) => m.month === "2024-09-01")!;
    expect(sep.balance).toBe(100000);
    expect(sep.interestFySoFar).toBe(6000); // 6 months × 1,000
    expect(sep.value).toBe(106000);
    const mar = l.months.find((m) => m.month === "2025-03-01")!;
    expect(mar.credited).toBe(12000);
    expect(mar.balance).toBe(112000);
    // Next year interest compounds on the credited balance.
    const apr = l.months.find((m) => m.month === "2025-04-01")!;
    expect(apr.rate).toBe(8.25);
    expect(apr.interest).toBeCloseTo((112000 * 8.25) / 1200, 2);
  });

  it("splits interest between your share and the company's share", () => {
    const l = buildPfLedger([o("2024-04-01", 75000, 25000)], { 2024: 12 }, "2025-03-01");
    expect(l.totals.employeeShare).toBe(84000);
    expect(l.totals.employerShare).toBe(28000);
  });

  it("a withdrawal stops interest on that money from its own month and everything after is recomputed", () => {
    const base = [o("2024-04-01", 50000, 50000)];
    const without = buildPfLedger(base, { 2024: 12 }, "2025-03-01");
    const withW = buildPfLedger([...base, w("2024-10-01", 40000)], { 2024: 12 }, "2025-03-01");
    // Apr-Sep: 6 × 1,000 on 1,00,000; Oct-Mar: 6 × 600 on 60,000.
    expect(without.years[0].interest).toBe(12000);
    expect(withW.years[0].interest).toBe(6000 + 3600);
    expect(withW.totals.withdrawn).toBe(40000);
    expect(withW.totals.value).toBe(60000 + 9600);
    // Taken from both shares in proportion.
    expect(withW.totals.employeeShare).toBe(withW.totals.employerShare);
    const oct = withW.months.find((m) => m.month === "2024-10-01")!;
    expect(oct.withdrawal).toBe(40000);
    expect(oct.interest).toBe(600);
  });

  it("caps a withdrawal at what is there, using interest earned so far after the balance", () => {
    const l = buildPfLedger([o("2024-04-01", 10000, 0), w("2024-07-01", 50000)], { 2024: 12 }, "2024-08-01");
    const jul = l.months.find((m) => m.month === "2024-07-01")!;
    // 3 months × 100 interest earned before July = 300 available on top.
    expect(jul.withdrawal).toBe(10300);
    expect(jul.withdrawalCapped).toBe(true);
    expect(l.totals.value).toBe(0);
  });

  it("carries on to 'asOf' with no entries and earns interest on the balance", () => {
    const l = buildPfLedger([c("2025-04-01", 1000, 1000)], {}, "2025-07-01");
    expect(l.months.map((m) => m.month)).toEqual(["2025-04-01", "2025-05-01", "2025-06-01", "2025-07-01"]);
    expect(l.months[3].interestFySoFar).toBeCloseTo(3 * (2000 * 8.25) / 1200, 2);
    expect(l.totals.lastContribution).toEqual({ month: "2025-04-01", employee: 1000, employer: 1000 });
  });

  it("summarises each financial year with opening, closing and growth", () => {
    const l = buildPfLedger([...fullYear(2024, 1000, 1000), ...fullYear(2025, 1000, 1000)], { 2024: 12, 2025: 12 }, "2026-03-01");
    expect(l.years.map((y) => y.label)).toEqual(["FY 2024-25", "FY 2025-26"]);
    const [y1, y2] = l.years;
    expect(y1.opening).toBe(0);
    expect(y1.growthPct).toBeNull();
    expect(y2.opening).toBe(25320);
    // 2nd year: 25,320 earns 12% (3,038.40) + the new money's 1,320.
    expect(y2.interest).toBe(3038.4 + 1320);
    expect(y2.closing).toBe(25320 + 24000 + 4358.4);
    expect(y2.running).toBe(false);
    expect(y2.growthPct).toBeCloseTo(((y2.closing - 25320) / 25320) * 100, 2);
  });

  it("marks the year still running", () => {
    const l = buildPfLedger([c("2026-04-01", 1000, 1000)], {}, "2026-12-01");
    expect(l.years[0].running).toBe(true);
  });
});

describe("projectPf", () => {
  it("projects with the same EPFO maths, raising contributions each April", () => {
    const l = buildPfLedger(fullYear(2024, 1000, 1000), { 2024: 12 }, "2025-03-01");
    const flat = projectPf(l.state, "2025-03-01", { employee: 1000, employer: 1000 }, 12, 1, 0);
    // One more identical year on 25,320: 3,038.40 + 1,320 interest.
    expect(flat.finalPutIn).toBe(24000);
    expect(flat.finalValue).toBeCloseTo(25320 + 24000 + 3038.4 + 1320, 2);
    const hiked = projectPf(l.state, "2025-03-01", { employee: 1000, employer: 1000 }, 12, 2, 10);
    expect(hiked.finalPutIn).toBe(24000 + 26400);
  });
});

describe("pfNetWorth", () => {
  it("counts money in less withdrawals as invested and today's value with interest", () => {
    const l = buildPfLedger([o("2024-04-01", 50000, 50000), w("2024-10-01", 40000)], { 2024: 12 }, "2024-12-01");
    const nw = pfNetWorth(l);
    expect(nw.dashboard.totalInvested).toBe(60000);
    expect(nw.dashboard.currentValue).toBe(l.totals.value);
    expect(nw.rows[0].entry.amount_added).toBe(100000);
  });
});

describe("parsePfEntryInput", () => {
  it("accepts a contribution and repeats it", () => {
    const r = parsePfEntryInput({ month: "2025-11", kind: "contribution", employee_amount: "1800", employer_amount: 550, repeat_months: 3 }, true);
    expect(Array.isArray(r) && r.map((x) => x.month)).toEqual(["2025-11-01", "2025-12-01", "2026-01-01"]);
  });

  it("rejects bad input", () => {
    expect(parsePfEntryInput({ month: "2025-13", kind: "contribution", employee_amount: 1 }, true)).toBeTypeOf("string");
    expect(parsePfEntryInput({ month: "2025-01", kind: "contribution" }, true)).toBeTypeOf("string");
    expect(parsePfEntryInput({ month: "2025-01", kind: "withdrawal", withdrawal_amount: 0 }, true)).toBeTypeOf("string");
    expect(parsePfEntryInput({ month: "2025-01", kind: "contribution", employee_amount: -5 }, true)).toBeTypeOf("string");
    expect(parsePfEntryInput({ month: "2025-01", kind: "withdrawal", withdrawal_amount: 5, repeat_months: 2 }, true)).toBeTypeOf("string");
    expect(parsePfEntryInput({ month: "2025-01", kind: "contribution", employee_amount: 5, repeat_months: 2 }, false)).toBeTypeOf("string");
  });

  it("zeroes the other fields for a withdrawal", () => {
    const r = parsePfEntryInput({ month: "2025-01-01", kind: "withdrawal", withdrawal_amount: 5000, employee_amount: 99 }, false);
    expect(r).toEqual([{ month: "2025-01-01", kind: "withdrawal", employee_amount: 0, employer_amount: 0, withdrawal_amount: 5000, note: null }]);
  });
});

describe("parsePfRatesInput", () => {
  it("accepts rates and clears", () => {
    expect(parsePfRatesInput({ rates: [{ fy_start: 2025, rate_pct: "8.25" }, { fy_start: 2024, rate_pct: "" }] })).toEqual([
      { fy_start: 2025, rate_pct: 8.25 },
      { fy_start: 2024, rate_pct: null },
    ]);
    expect(parsePfRatesInput({ rates: [{ fy_start: 2025, rate_pct: 50 }] })).toBeTypeOf("string");
  });
});
