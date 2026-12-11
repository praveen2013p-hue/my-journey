import { describe, expect, it } from "vitest";
import type { MutualFundHoldingRow } from "./db/schema-types";
import { guessCategory, holdingValue, parseHoldingInput, summariseHoldings } from "./mf-holdings";

const row = (p: Partial<MutualFundHoldingRow>): MutualFundHoldingRow => ({
  id: "x",
  user_id: "u",
  profile_id: "p",
  scheme_name: "Fund",
  scheme_code: null,
  amc: null,
  category: "equity",
  plan: "direct",
  sip_amount: 0,
  sip_day: null,
  invested_amount: 0,
  units: null,
  current_value: null,
  nav: null,
  nav_date: null,
  started_on: null,
  status: "active",
  notes: null,
  created_at: "",
  updated_at: "",
  ...p,
});

describe("parseHoldingInput", () => {
  it("accepts a minimal new fund and fills defaults", () => {
    const r = parseHoldingInput({ scheme_name: "  PPFAS Flexi  " }, false);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.scheme_name).toBe("PPFAS Flexi");
      expect(r.value.category).toBe("equity");
      expect(r.value.status).toBe("active");
      expect(r.value.units).toBeNull();
      expect(r.value.sip_amount).toBe(0);
    }
  });
  it("rejects bad values", () => {
    expect(parseHoldingInput({ scheme_name: "" }, false).ok).toBe(false);
    expect(parseHoldingInput({ scheme_name: "a", units: -1 }, false).ok).toBe(false);
    expect(parseHoldingInput({ scheme_name: "a", category: "crypto" }, false).ok).toBe(false);
    expect(parseHoldingInput({ scheme_name: "a", scheme_code: "abc" }, false).ok).toBe(false);
    expect(parseHoldingInput({ scheme_name: "a", sip_day: 40 }, false).ok).toBe(false);
  });
  it("a partial update only touches the fields sent", () => {
    const r = parseHoldingInput({ sip_amount: "5000" }, true);
    expect(r).toEqual({ ok: true, value: { sip_amount: 5000 } });
  });
});

describe("holdings maths", () => {
  it("values by units x NAV, then typed value, then money in", () => {
    expect(holdingValue(row({ units: 10, nav: 50, current_value: 1, invested_amount: 2 }))).toBe(500);
    expect(holdingValue(row({ current_value: 700, invested_amount: 2 }))).toBe(700);
    expect(holdingValue(row({ invested_amount: 300 }))).toBe(300);
    expect(holdingValue(row({ invested_amount: 300, status: "redeemed" }))).toBe(0);
  });
  it("summarises the tax mix and SIP of running funds", () => {
    const s = summariseHoldings([
      row({ current_value: 600, sip_amount: 1000 }),
      row({ category: "debt", current_value: 300, status: "paused", sip_amount: 500 }),
      row({ category: "gold", current_value: 100 }),
    ]);
    expect(s.value).toBe(1000);
    expect(s.monthlySip).toBe(1000);
    expect(s.mix).toEqual({ equity: 0.6, debt: 0.3, other: 0.1 });
  });
  it("guesses a category from AMFI's text", () => {
    expect(guessCategory("Equity Scheme - Flexi Cap Fund")).toBe("equity");
    expect(guessCategory("Equity Scheme - ELSS")).toBe("elss");
    expect(guessCategory("Other Scheme - Index Funds")).toBe("index");
    expect(guessCategory("Debt Scheme - Liquid Fund")).toBe("liquid");
    expect(guessCategory("Hybrid Scheme - Balanced Advantage")).toBe("hybrid_equity");
    expect(guessCategory("Hybrid Scheme - Conservative Hybrid Fund")).toBe("hybrid_debt");
    expect(guessCategory("Other Scheme - FoF Overseas", "Nasdaq 100 FoF")).toBe("international");
    expect(guessCategory("Debt Scheme - Corporate Bond Fund")).toBe("debt");
  });
});
