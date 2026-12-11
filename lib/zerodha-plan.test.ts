import { describe, expect, it } from "vitest";
import { combineProjections, parseZerodhaInput, projectInvestment, yearStatus } from "./zerodha-plan";

const base = { amount: 100000, start_year: 2027, years: 3, target_pct: 20, retain_pct: 10, year_plan: [] };

describe("projectInvestment", () => {
  it("keeps retain % of the ORIGINAL amount each year and takes out the rest", () => {
    const p = projectInvestment({ ...base, retain_pct: 10 });
    // Keep 10% of 1,00,000 = 10,000 every year, whatever the balance or earning.
    expect(p.rows[0]).toMatchObject({ year: 2027, opening: 100000, targetEarning: 20000, retained: 10000, withdrawn: 10000, closing: 110000 });
    expect(p.rows[1]).toMatchObject({ opening: 110000, targetEarning: 22000, retained: 10000, withdrawn: 12000, closing: 120000 });
    expect(p.rows[2]).toMatchObject({ opening: 120000, targetEarning: 24000, retained: 10000, withdrawn: 14000, closing: 130000 });
    expect(p.finalValue).toBe(130000);
    expect(p.totalRetained).toBe(30000);
    expect(p.totalWithdrawn).toBe(36000);
  });

  it("never keeps more than the year earned", () => {
    const p = projectInvestment({ ...base, years: 1, retain_pct: 50 });
    expect(p.rows[0]).toMatchObject({ targetEarning: 20000, retained: 20000, withdrawn: 0, closing: 120000 });
  });

  it("uses year overrides and the actual earning when logged", () => {
    const p = projectInvestment({
      ...base,
      year_plan: [
        { year: 2027, actual_earning: 30000 },
        { year: 2028, target_pct: 10, retain_pct: 5 },
      ],
      retain_pct: 10,
    });
    expect(p.rows[0]).toMatchObject({ earning: 30000, retained: 10000, withdrawn: 20000, closing: 110000, status: "ahead" });
    expect(p.rows[1]).toMatchObject({ targetPct: 10, retainPct: 5, targetEarning: 11000, retained: 5000, withdrawn: 6000, closing: 115000, status: "planned" });
  });

  it("takes a loss fully off the capital, nothing withdrawn", () => {
    const p = projectInvestment({ ...base, years: 1, year_plan: [{ year: 2027, actual_earning: -5000 }] });
    expect(p.rows[0]).toMatchObject({ retained: -5000, withdrawn: 0, closing: 95000, status: "behind" });
  });
});

describe("yearStatus", () => {
  it("grades actual against target", () => {
    expect(yearStatus(null, 100)).toBe("planned");
    expect(yearStatus(100, 100)).toBe("ahead");
    expect(yearStatus(85, 100)).toBe("near");
    expect(yearStatus(50, 100)).toBe("behind");
  });
});

describe("combineProjections", () => {
  it("adds amounts by calendar year and holds finished plans flat", () => {
    const a = { ...base, years: 1 };
    const b = { ...base, start_year: 2028, amount: 50000, years: 1 };
    const rows = combineProjections([
      { start_year: a.start_year, amount: a.amount, projection: projectInvestment(a) },
      { start_year: b.start_year, amount: b.amount, projection: projectInvestment(b) },
    ]);
    expect(rows.map((r) => r.year)).toEqual([2027, 2028]);
    expect(rows[1]).toMatchObject({ opening: 160000, earning: 10000, retained: 5000, closing: 165000, activeCount: 1 });
  });
});

describe("parseZerodhaInput", () => {
  it("accepts a valid body and drops empty or out-of-range years", () => {
    const out = parseZerodhaInput({
      name: " Swing ",
      amount: "100000",
      start_year: 2027,
      years: 2,
      target_pct: 18,
      retain_pct: 60,
      year_plan: [{ year: 2027, target_pct: "" }, { year: 2028, retain_pct: 80 }, { year: 2035, target_pct: 5 }],
    });
    expect(out).toMatchObject({ name: "Swing", amount: 100000, year_plan: [{ year: 2028, target_pct: null, retain_pct: 80, actual_earning: null }] });
  });

  it("rejects bad input with a message", () => {
    expect(typeof parseZerodhaInput({ name: "", amount: 1, start_year: 2027, years: 1, target_pct: 1, retain_pct: 1 })).toBe("string");
    expect(typeof parseZerodhaInput({ name: "x", amount: 1, start_year: 2027, years: 1, target_pct: 1, retain_pct: 120 })).toBe("string");
    expect(typeof parseZerodhaInput({ name: "x", amount: -1, start_year: 2027, years: 1, target_pct: 1, retain_pct: 1 })).toBe("string");
  });
});

describe("zerodhaNetWorth", () => {
  it("counts the start-of-year balance, never future earnings", async () => {
    const { zerodhaNetWorth } = await import("./zerodha-plan");
    const nw = zerodhaNetWorth(
      [
        { ...base, start_year: 2025, years: 3 },
        { ...base, start_year: 2028, amount: 999 },
      ],
      2026,
    );
    // 2025 opens at 1,00,000; 2026 opens at 1,10,000 (10,000 kept, 10,000 taken out in 2025).
    expect(nw.rows.map((r) => r.entry)).toEqual([
      { month: "2025-01-01", amount_added: 100000, withdrawal: 0, current_value: 100000 },
      // The 2028 amount (999) is already in Zerodha, so it counts now at face value.
      { month: "2026-01-01", amount_added: 999, withdrawal: 10000, current_value: 110999 },
    ]);
    expect(nw.dashboard).toMatchObject({ latestMonth: "2026-01-01", currentValue: 110999, totalInvested: 90999, gainAbs: 20000 });
  });

  it("counts an amount whose plan starts later at its original amount now", async () => {
    const { zerodhaNetWorth } = await import("./zerodha-plan");
    const nw = zerodhaNetWorth([{ ...base, start_year: 2027 }], 2026);
    expect(nw.dashboard).toMatchObject({ latestMonth: "2026-01-01", currentValue: 100000, totalInvested: 100000, gainAbs: 0 });
    const mixed = zerodhaNetWorth([{ ...base, start_year: 2026 }, { ...base, start_year: 2028, amount: 5000 }], 2026);
    expect(mixed.dashboard).toMatchObject({ currentValue: 105000, totalInvested: 105000 });
  });

  it("is empty with no amounts", async () => {
    const { zerodhaNetWorth } = await import("./zerodha-plan");
    expect(zerodhaNetWorth([], 2026).dashboard.latestMonth).toBeNull();
  });
});

describe("US market amounts", () => {
  it("scales the whole plan exactly by the USD/INR rate", async () => {
    const { convertInvestment } = await import("./zerodha-plan");
    const usd = { ...base, amount: 1000, year_plan: [{ year: 2027, actual_earning: 300 }] };
    const inr = convertInvestment(usd, 84);
    expect(inr.amount).toBe(84000);
    const a = projectInvestment(usd);
    const b = projectInvestment(inr);
    expect(b.finalValue).toBeCloseTo(a.finalValue * 84, 2);
    expect(b.totalWithdrawn).toBeCloseTo(a.totalWithdrawn * 84, 2);
  });

  it("keeps the market from the request and defaults to India", () => {
    const body = { name: "x", amount: 1, start_year: 2027, years: 1, target_pct: 1, retain_pct: 1 };
    expect(parseZerodhaInput({ ...body, market: "US" })).toMatchObject({ market: "US" });
    expect(parseZerodhaInput(body)).toMatchObject({ market: "IN" });
    expect(parseZerodhaInput({ ...body, market: "XX" })).toMatchObject({ market: "IN" });
  });
});
