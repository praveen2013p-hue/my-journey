import { describe, expect, it } from "vitest";
import {
  computeNetWorthBreakdown,
  computeNetWorthDashboard,
  computeNetWorthClasses,
  computeNetWorthWealthSeries,
  entityMoves,
  netWorthByYear,
  type NetWorthEntity,
} from "./net-worth-stats";

function entity(
  name: string,
  kind: "mutual_fund" | "nps",
  rows: Array<{ month: string; amount_added: number; withdrawal?: number; current_value: number }>,
): NetWorthEntity {
  let cumulativeInvested = 0;
  const viewRows = rows.map((r) => {
    cumulativeInvested += r.amount_added - (r.withdrawal ?? 0);
    return {
      entry: { month: r.month, amount_added: r.amount_added, withdrawal: r.withdrawal ?? 0, current_value: r.current_value },
      cumulativeInvested,
    };
  });
  const latest = viewRows[viewRows.length - 1];
  return {
    name,
    kind,
    dashboard: {
      latestMonth: latest ? latest.entry.month : null,
      totalInvested: latest ? latest.cumulativeInvested : null,
      currentValue: latest ? latest.entry.current_value : null,
      gainAbs: latest ? latest.entry.current_value - latest.cumulativeInvested : null,
      gainPct: latest && latest.cumulativeInvested > 0 ? ((latest.entry.current_value - latest.cumulativeInvested) / latest.cumulativeInvested) * 100 : null,
      xirrPct: null, // irrelevant to net-worth-stats - it pools raw flows, never reads this field
    },
    rows: viewRows,
    href: kind === "nps" ? "/nps" : `/mutual-funds?profile=${name}`,
  };
}

describe("computeNetWorthDashboard", () => {
  it("returns an all-zero, null dashboard when no entity has any entries", () => {
    const dashboard = computeNetWorthDashboard([entity("Self", "mutual_fund", []), entity("NPS", "nps", [])]);
    expect(dashboard).toEqual({
      currentValue: 0,
      totalInvested: 0,
      gainAbs: 0,
      gainPct: null,
      xirrPct: null,
      latestMonth: null,
      safeSwpMonthly: 0,
      safeSwpSustain: { status: "no_capital" },
      vsLastMonth: null,
      vsLastYear: null,
      gainVsLastMonth: null,
      gainVsLastYear: null,
    });
  });

  it("computes Safe SWP (4% of the combined current value) and its sustain-years projection from the pooled XIRR", () => {
    const self = entity("Self", "mutual_fund", [
      { month: "2024-01-01", amount_added: 100000, current_value: 100000 },
      { month: "2025-01-01", amount_added: 0, current_value: 102000 },
    ]);
    const dashboard = computeNetWorthDashboard([self]);
    expect(dashboard.safeSwpMonthly).toBeCloseTo((dashboard.currentValue * 0.04) / 12, 6);
    expect(dashboard.safeSwpSustain.status).toBe("projected");
  });

  it("sums current value and invested across every entity", () => {
    const self = entity("Self", "mutual_fund", [{ month: "2024-01-01", amount_added: 100000, current_value: 100000 }]);
    const nps = entity("NPS", "nps", [{ month: "2024-01-01", amount_added: 50000, current_value: 50000 }]);
    const dashboard = computeNetWorthDashboard([self, nps]);
    expect(dashboard.totalInvested).toBe(150000);
    expect(dashboard.currentValue).toBe(150000);
    expect(dashboard.gainAbs).toBe(0);
  });

  it("hand-verified: pooled XIRR from two entities matches a single-entity XIRR built from the same combined flows", () => {
    // Self: invest 100000 on 2024-01-01, worth 110000 a year later.
    const self = entity("Self", "mutual_fund", [
      { month: "2024-01-01", amount_added: 100000, current_value: 100000 },
      { month: "2025-01-01", amount_added: 0, current_value: 110000 },
    ]);
    // NPS: invest 100000 on 2024-01-01 too, also worth 110000 a year later -
    // pooling two identical streams should give exactly the same XIRR as
    // either stream alone (10%), since doubling every flow changes nothing
    // about the rate that zeroes the combined NPV.
    const nps = entity("NPS", "nps", [
      { month: "2024-01-01", amount_added: 100000, current_value: 100000 },
      { month: "2025-01-01", amount_added: 0, current_value: 110000 },
    ]);
    const dashboard = computeNetWorthDashboard([self, nps]);
    expect(dashboard.currentValue).toBe(220000);
    expect(dashboard.totalInvested).toBe(200000);
    expect(dashboard.xirrPct).not.toBeNull();
    expect(dashboard.xirrPct!).toBeCloseTo(10, 0);
  });

  it("pooled gainPct is null (never an inverted-sign number) when the pooled totalInvested is exactly 0 or negative", () => {
    // One entity's own net invested has gone negative (a withdrawal bigger
    // than net invested-to-date), dragging the POOLED total non-positive too,
    // even though the pooled gainAbs is a real profit.
    const self = entity("Self", "mutual_fund", [
      { month: "2024-01-01", amount_added: 100000, current_value: 100000 },
      { month: "2024-02-01", amount_added: 0, withdrawal: 150000, current_value: 10000 },
    ]);
    const nps = entity("NPS", "nps", [{ month: "2024-02-01", amount_added: 0, current_value: 1000 }]);
    const dashboard = computeNetWorthDashboard([self, nps]);
    expect(dashboard.totalInvested).toBe(-50000);
    expect(dashboard.gainAbs).toBeGreaterThan(0);
    expect(dashboard.gainPct).toBeNull();
  });

  it("pools genuinely different cash-flow timing correctly, not as an average of individual XIRRs", () => {
    // Self: a single 100000 lump sum on 2024-01-01, doubled to 200000 by
    // 2025-01-01 (100% XIRR).
    const self = entity("Self", "mutual_fund", [
      { month: "2024-01-01", amount_added: 100000, current_value: 100000 },
      { month: "2025-01-01", amount_added: 0, current_value: 200000 },
    ]);
    // NPS: nine times as much capital (900000), flat (0% return).
    const nps = entity("NPS", "nps", [
      { month: "2024-01-01", amount_added: 900000, current_value: 900000 },
      { month: "2025-01-01", amount_added: 0, current_value: 900000 },
    ]);
    const dashboard = computeNetWorthDashboard([self, nps]);
    // A naive average of 100% and 0% would say 50%. The capital-weighted
    // truth: combined invested 1,000,000 -> combined terminal 1,100,000,
    // i.e. exactly 10% - the same arithmetic as the two-identical-streams
    // case above, just with uneven weights.
    expect(dashboard.xirrPct!).toBeCloseTo(10, 0);
    expect(dashboard.xirrPct!).not.toBeCloseTo(50, 0);
  });

  it("uses each entity's own latest month, forward-filling an entity that hasn't been updated as recently", () => {
    const self = entity("Self", "mutual_fund", [
      { month: "2024-01-01", amount_added: 100000, current_value: 100000 },
      { month: "2024-06-01", amount_added: 0, current_value: 105000 },
    ]);
    // NPS has no entry at all for 2024-06 yet - its 2024-01 value should
    // still count at the combined terminal month (2024-06), not drop out.
    const nps = entity("NPS", "nps", [{ month: "2024-01-01", amount_added: 50000, current_value: 50000 }]);
    const dashboard = computeNetWorthDashboard([self, nps]);
    expect(dashboard.latestMonth).toBe("2024-06-01");
    expect(dashboard.currentValue).toBe(155000); // 105000 + 50000, NPS forward-filled
  });

  it("vsLastMonth/vsLastYear pool every entity's forward-filled value, not just an exact-match entry", () => {
    // Self has an entry every month; NPS only entered Jan and skipped Feb -
    // the combined "one month ago" figure must still include NPS's
    // forward-filled Jan value, not drop NPS out entirely.
    const self = entity("Self", "mutual_fund", [
      { month: "2024-01-01", amount_added: 100000, current_value: 100000 },
      { month: "2024-02-01", amount_added: 0, current_value: 110000 },
    ]);
    const nps = entity("NPS", "nps", [{ month: "2024-01-01", amount_added: 50000, current_value: 50000 }]);
    const dashboard = computeNetWorthDashboard([self, nps]);

    expect(dashboard.currentValue).toBe(160000); // 110000 + 50000 (NPS forward-filled)
    expect(dashboard.vsLastMonth).not.toBeNull();
    // One month ago (Jan): Self=100000, NPS=50000 -> 150000. 160000-150000=10000.
    expect(dashboard.vsLastMonth!.valueChangeAbs).toBe(10000);
    expect(dashboard.vsLastMonth!.valueChangePct).toBeCloseTo((10000 / 150000) * 100, 6);
  });

  it("vsLastMonth is null only when NO entity has any entry before that comparison month - an entity that simply hadn't started yet still contributes 0, not an exclusion", () => {
    // Self has 2 months of history; NPS only just opened this month - NPS
    // correctly contributes 0 to "one month ago," it isn't excluded from
    // the comparison (its absence is real: that money didn't exist yet).
    const self = entity("Self", "mutual_fund", [
      { month: "2024-01-01", amount_added: 100000, current_value: 100000 },
      { month: "2024-02-01", amount_added: 0, current_value: 110000 },
    ]);
    const nps = entity("NPS", "nps", [{ month: "2024-02-01", amount_added: 20000, current_value: 20000 }]);
    const dashboard = computeNetWorthDashboard([self, nps]);

    expect(dashboard.currentValue).toBe(130000); // 110000 + 20000
    expect(dashboard.vsLastMonth).not.toBeNull();
    // One month ago (Jan): Self=100000, NPS has nothing yet (contributes 0) -> 100000.
    expect(dashboard.vsLastMonth!.valueChangeAbs).toBe(30000);
  });

  it("vsLastMonth/vsLastYear are both null when nothing existed yet even one month before the only entry anywhere", () => {
    const self = entity("Self", "mutual_fund", [{ month: "2024-01-01", amount_added: 100000, current_value: 100000 }]);
    const dashboard = computeNetWorthDashboard([self]);
    expect(dashboard.vsLastMonth).toBeNull();
    expect(dashboard.vsLastYear).toBeNull();
  });

  it("vsLastYear compares against 12 months back the same forward-filled way", () => {
    const self = entity("Self", "mutual_fund", [
      { month: "2023-01-01", amount_added: 100000, current_value: 100000 },
      { month: "2024-01-01", amount_added: 0, current_value: 120000 },
    ]);
    const dashboard = computeNetWorthDashboard([self]);
    expect(dashboard.vsLastYear).not.toBeNull();
    expect(dashboard.vsLastYear!.valueChangeAbs).toBe(20000);
    expect(dashboard.vsLastYear!.valueChangePct).toBeCloseTo(20, 6);
  });

  it("gainVsLastMonth isolates real profit growth from a fresh contribution - hand-verifiable", () => {
    // Jan: invest 100000, worth 100000 (gain=0). Feb: add another 50000
    // (invested -> 150000) and the value rises to 160000 (gain=10000).
    // The raw VALUE change is +60000 (100000 added this month's deposit
    // plus 10000 of real gain), but the P&L change is only +10000 - the
    // actual investment performance, excluding the new principal.
    const self = entity("Self", "mutual_fund", [
      { month: "2024-01-01", amount_added: 100000, current_value: 100000 },
      { month: "2024-02-01", amount_added: 50000, current_value: 160000 },
    ]);
    const dashboard = computeNetWorthDashboard([self]);
    expect(dashboard.vsLastMonth!.valueChangeAbs).toBe(60000);
    expect(dashboard.gainVsLastMonth!.valueChangeAbs).toBe(10000);
  });

  it("gainVsLastMonth pools every entity's gain the same forward-filled way as vsLastMonth", () => {
    const self = entity("Self", "mutual_fund", [
      { month: "2024-01-01", amount_added: 100000, current_value: 100000 },
      { month: "2024-02-01", amount_added: 0, current_value: 110000 }, // gain 0 -> 10000
    ]);
    const nps = entity("NPS", "nps", [
      { month: "2024-01-01", amount_added: 50000, current_value: 45000 }, // gain -5000, unchanged in Feb (no entry yet)
    ]);
    const dashboard = computeNetWorthDashboard([self, nps]);
    // Current combined gain: (110000-100000) + (45000-50000) = 10000 - 5000 = 5000.
    // Jan combined gain (NPS forward-filled from its only entry): 0 + (-5000) = -5000.
    expect(dashboard.gainAbs).toBe(5000);
    expect(dashboard.gainVsLastMonth).not.toBeNull();
    expect(dashboard.gainVsLastMonth!.valueChangeAbs).toBe(10000); // 5000 - (-5000)
  });

  it("gainVsLastMonth/gainVsLastYear's percent is null (never sign-inverted) when the comparison period's gain was zero or negative", () => {
    // Combined gain last month = -10000 (a loss); this month = +1000 (a real
    // turnaround). valueChangeAbs is correctly +11000, but a naive
    // (11000 / -10000) * 100 would show "-110%" next to a positive change -
    // periodChange's percent math has no positive-base guard, so this must
    // use a dedicated null-on-non-positive-base path instead.
    const self = entity("Self", "mutual_fund", [
      { month: "2024-01-01", amount_added: 100000, current_value: 90000 }, // gain -10000
      { month: "2024-02-01", amount_added: 0, current_value: 101000 }, // gain +1000
    ]);
    const dashboard = computeNetWorthDashboard([self]);
    expect(dashboard.gainVsLastMonth).not.toBeNull();
    expect(dashboard.gainVsLastMonth!.valueChangeAbs).toBe(11000);
    expect(dashboard.gainVsLastMonth!.valueChangePct).toBeNull();
  });

  it("gainVsLastMonth's percent computes normally when the comparison period's gain was positive", () => {
    // Jan gain = 100000 (invest 100000, worth 200000). Feb gain = 120000
    // (no new money, worth 220000). Percent change in gain itself:
    // (120000 - 100000) / 100000 * 100 = 20%.
    const self = entity("Self", "mutual_fund", [
      { month: "2024-01-01", amount_added: 100000, current_value: 200000 },
      { month: "2024-02-01", amount_added: 0, current_value: 220000 },
    ]);
    const dashboard = computeNetWorthDashboard([self]);
    expect(dashboard.gainVsLastMonth).not.toBeNull();
    expect(dashboard.gainVsLastMonth!.valueChangeAbs).toBe(20000);
    expect(dashboard.gainVsLastMonth!.valueChangePct).toBeCloseTo(20, 6);
  });

  it("gainVsLastMonth/gainVsLastYear are null under the same 'nothing to compare against yet' condition as vsLastMonth/vsLastYear", () => {
    const self = entity("Self", "mutual_fund", [{ month: "2024-01-01", amount_added: 100000, current_value: 100000 }]);
    const dashboard = computeNetWorthDashboard([self]);
    expect(dashboard.gainVsLastMonth).toBeNull();
    expect(dashboard.gainVsLastYear).toBeNull();
  });
});

describe("computeNetWorthBreakdown", () => {
  it("returns one row per entity, each entity's own already-computed figures untouched", () => {
    const self = entity("Self", "mutual_fund", [{ month: "2024-01-01", amount_added: 100000, current_value: 120000 }]);
    const wife = entity("Wife", "mutual_fund", [{ month: "2024-01-01", amount_added: 50000, current_value: 45000 }]);
    const rows = computeNetWorthBreakdown([self, wife]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ name: "Self", kind: "mutual_fund", currentValue: 120000, invested: 100000, gainAbs: 20000 });
    expect(rows[1]).toMatchObject({ name: "Wife", kind: "mutual_fund", currentValue: 45000, invested: 50000, gainAbs: -5000 });
  });

  it("reports an entity with no entries as all zeros, not an error", () => {
    const empty = entity("Son", "mutual_fund", []);
    const rows = computeNetWorthBreakdown([empty]);
    expect(rows[0]).toMatchObject({ currentValue: 0, invested: 0, gainAbs: 0, gainPct: null, xirrPct: null });
  });
});

describe("computeNetWorthWealthSeries", () => {
  it("forward-fills a profile with a gap month rather than zero-filling it", () => {
    const self = entity("Self", "mutual_fund", [
      { month: "2024-01-01", amount_added: 100000, current_value: 100000 },
      { month: "2024-03-01", amount_added: 0, current_value: 110000 },
    ]);
    const nps = entity("NPS", "nps", [
      { month: "2024-01-01", amount_added: 50000, current_value: 50000 },
      { month: "2024-02-01", amount_added: 0, current_value: 52000 },
      { month: "2024-03-01", amount_added: 0, current_value: 54000 },
    ]);
    const series = computeNetWorthWealthSeries([self, nps]);
    expect(series.map((p) => p.month)).toEqual(["2024-01-01", "2024-02-01", "2024-03-01"]);
    // Feb: Self has no entry yet - forward-filled at its Jan value (100000), not 0.
    expect(series[1]).toEqual({ month: "2024-02-01", invested: 150000, value: 152000 });
    expect(series[2]).toEqual({ month: "2024-03-01", invested: 150000, value: 164000 });
  });

  it("returns an empty series when no entity has any entries", () => {
    expect(computeNetWorthWealthSeries([entity("Self", "mutual_fund", []), entity("NPS", "nps", [])])).toEqual([]);
  });
});

describe("Net Worth redesign helpers", () => {
  const self = entity("Self", "mutual_fund", [
    { month: "2025-11-01", amount_added: 100, current_value: 100 },
    { month: "2025-12-01", amount_added: 100, current_value: 230 },
    { month: "2026-01-01", amount_added: 100, current_value: 360 },
  ]);
  const wife = entity("Wife", "mutual_fund", [{ month: "2026-01-01", amount_added: 50, current_value: 55 }]);
  const nps = entity("NPS", "nps", [
    { month: "2025-12-01", amount_added: 200, current_value: 210 },
  ]);

  it("entityMoves add up to the combined month change, split into money in and markets", () => {
    const all = [self, wife, nps];
    const moves = entityMoves(all, 1);
    const d = computeNetWorthDashboard(all);
    const value = moves.reduce((s, m) => s + (m?.value ?? 0), 0);
    const market = moves.reduce((s, m) => s + (m?.market ?? 0), 0);
    expect(value).toBe(d.vsLastMonth!.valueChangeAbs);
    expect(market).toBe(d.gainVsLastMonth!.valueChangeAbs);
    // NPS has no January entry: forward-filled, so it did not move.
    expect(moves[2]).toEqual({ value: 0, market: 0 });
    // Wife started in January: all of it is new.
    expect(moves[1]).toEqual({ value: 55, market: 5 });
  });

  it("entityMoves is null when nothing existed back then", () => {
    expect(entityMoves([self], 12)).toEqual([null]);
  });

  it("groups family mutual funds into one class, biggest first, shares add to 100", () => {
    const classes = computeNetWorthClasses([self, nps, wife]);
    expect(classes.map((c) => c.id)).toEqual(["mutual_fund", "nps"]);
    expect(classes[0].members.map((m) => m.name)).toEqual(["Self", "Wife"]);
    expect(classes[0].currentValue).toBe(415);
    expect(classes[0].invested).toBe(350);
    expect(classes.reduce((s, c) => s + c.sharePct, 0)).toBeCloseTo(100);
    expect(classes[0].month).toEqual({ value: 185, market: 35 });
  });

  it("keeps Zerodha India and US apart", () => {
    const z = { ...entity("Zerodha", "nps", [{ month: "2026-01-01", amount_added: 10, current_value: 10 }]), kind: "zerodha" as const, market: "IN" as const };
    const zu = { ...z, name: "Zerodha US", market: "US" as const };
    expect(computeNetWorthClasses([z, zu]).map((c) => c.id).sort()).toEqual(["zerodha_in", "zerodha_us"]);
  });

  it("netWorthByYear takes each year's last month and splits the change", () => {
    const years = netWorthByYear(computeNetWorthWealthSeries([self, nps]));
    expect(years).toEqual([
      { year: 2025, endValue: 440, endInvested: 400, change: 440, added: 400, market: 40, changePct: null },
      { year: 2026, endValue: 570, endInvested: 500, change: 130, added: 100, market: 30, changePct: (130 / 440) * 100 },
    ]);
  });
});
