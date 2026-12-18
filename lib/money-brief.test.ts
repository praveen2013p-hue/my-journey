import { describe, expect, it } from "vitest";
import { briefMoney, buildAttention, netWorthDeltas, receivedWithin } from "./money-brief";

describe("buildAttention", () => {
  it("keeps only dues within 7 days, most urgent first, and nudges for a missing month", () => {
    const r = buildAttention({
      vault: [
        { id: "1", title: "Car insurance", institution: "HDFC", daysUntilDue: 5 },
        { id: "2", title: "FD", institution: "SBI", daysUntilDue: 20 },
      ],
      agenda: [{ id: "x", title: "Pay school fee", what: "Due", days: -2 }],
      latestNetWorthMonth: "2026-11",
      monthlySip: 50000,
      todayKey: "2026-12-18",
    });
    expect(r.map((i) => i.id)).toEqual(["a-x", "v-1", "nw-month"]);
    expect(r[0].tone).toBe("red");
    expect(r[1].tone).toBe("amber");
    expect(r[2].detail).toContain("₹50K");
  });
  it("is empty when nothing is due", () => {
    expect(buildAttention({ vault: [], agenda: [], latestNetWorthMonth: "2026-12", monthlySip: 0, todayKey: "2026-12-18" })).toEqual([]);
  });
});

describe("netWorthDeltas", () => {
  it("compares with last month and 3 months ago", () => {
    const pts = ["08", "09", "10", "11"].map((m, i) => ({ month: `2026-${m}`, value: 100 + i * 10 }));
    const d = netWorthDeltas(pts);
    expect(d[0]).toMatchObject({ label: "vs last month", abs: 10 });
    expect(d[1]).toMatchObject({ label: "vs 3 months ago", abs: 30 });
  });
  it("is empty with one point", () => expect(netWorthDeltas([{ month: "2026-11", value: 1 }])).toEqual([]));
});

describe("briefMoney", () => {
  it("formats US and IN", () => {
    expect(briefMoney("US", -1500)).toBe("-$1.5K");
    expect(briefMoney("IN", 120000)).toBe("₹1.2 L");
  });
});

describe("receivedWithin", () => {
  it("keeps only the last 24 hours", () => {
    const now = Date.parse("2026-12-18T12:00:00Z");
    const r = receivedWithin([{ receivedAt: "2026-12-18T01:00:00Z" }, { receivedAt: "2026-12-16T01:00:00Z" }], 24, now);
    expect(r).toHaveLength(1);
  });
});
