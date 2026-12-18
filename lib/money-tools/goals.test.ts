import { describe, expect, it } from "vitest";
import { computeGoal } from "./goals";

const base = { returnPct: 12, today: "2026-12-18" };

describe("computeGoal", () => {
  it("is reached when you already have the target", () => {
    expect(computeGoal({ ...base, target: 100, current: 150, monthly: 0, targetDate: null }).status).toBe("reached");
  });
  it("says behind when the SIP is too small for the date, with the needed amount", () => {
    const r = computeGoal({ ...base, target: 10_000_000, current: 1_000_000, monthly: 10_000, targetDate: "2031-12-18" });
    expect(r.status).toBe("behind");
    expect(r.neededMonthly!).toBeGreaterThan(10_000);
    expect(r.shortfall!).toBeGreaterThan(0);
  });
  it("says ahead/on track when the pace beats the date", () => {
    const r = computeGoal({ ...base, target: 2_000_000, current: 1_500_000, monthly: 50_000, targetDate: "2036-12-18" });
    expect(["ahead", "on_track"]).toContain(r.status);
    expect(r.reachMonth).not.toBeNull();
  });
  it("works without a date", () => {
    const r = computeGoal({ ...base, target: 5_000_000, current: 500_000, monthly: 25_000, targetDate: null });
    expect(r.status).toBe("no_date");
    expect(r.monthsAtPace).not.toBeNull();
  });
});
