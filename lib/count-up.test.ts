import { describe, expect, it } from "vitest";
import { countUpValueAt, easeOutExpo, formatCountUp } from "./count-up";
import { formatMoney } from "./format-money";

describe("count-up", () => {
  it("eases from 0 to exactly 1", () => {
    expect(easeOutExpo(0)).toBe(0);
    expect(easeOutExpo(1)).toBe(1);
    expect(easeOutExpo(0.5)).toBeGreaterThan(0.9);
  });

  it("lands exactly on the target value and never overshoots", () => {
    expect(countUpValueAt(0, 1234567, 5000, 1000)).toBe(1234567);
    expect(countUpValueAt(0, 100, 0, 1000)).toBe(0);
    const mid = countUpValueAt(0, 100, 300, 1000);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(100);
    expect(countUpValueAt(0, -500, 400, 1000)).toBeLessThan(0);
  });

  it("handles a zero duration by jumping straight to the value", () => {
    expect(countUpValueAt(10, 20, 0, 0)).toBe(20);
  });

  it("formats the final frame identically to formatMoney", () => {
    expect(formatCountUp(1234567.4, "IN")).toBe(formatMoney("IN", 1234567.4));
    expect(formatCountUp(-98765.6, "US")).toBe(formatMoney("US", -98765.6));
    expect(formatCountUp(12.6, "int")).toBe("13");
    expect(formatCountUp(3.14159, "fixed2")).toBe("3.14");
  });
});
