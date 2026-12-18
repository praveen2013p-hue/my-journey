import { describe, expect, it } from "vitest";
import { positionSize } from "./position-size";

describe("positionSize", () => {
  it("sizes a long so the stop loses the chosen risk", () => {
    const r = positionSize({ capital: 1_000_000, riskPct: 1, entry: 500, stop: 480 });
    expect(r.qty).toBe(500); // risk 10,000 / 20
    expect(r.positionValue).toBe(250_000);
    expect(r.actualRisk).toBe(10_000);
    expect(r.direction).toBe("long");
  });

  it("caps by max position size and by cash", () => {
    const r = positionSize({ capital: 1_000_000, riskPct: 2, entry: 500, stop: 490, maxPositionPct: 10 });
    expect(r.qty).toBe(200);
    expect(r.limitedBy).toBe("max_position");
    const c = positionSize({ capital: 10_000, riskPct: 5, entry: 100, stop: 99 });
    expect(c.qty).toBe(100);
    expect(c.limitedBy).toBe("capital");
  });

  it("works out reward to risk and handles bad input", () => {
    const r = positionSize({ capital: 100_000, riskPct: 1, entry: 100, stop: 95, target: 115 });
    expect(r.rewardRisk).toBeCloseTo(3, 5);
    expect(positionSize({ capital: 100_000, riskPct: 1, entry: 100, stop: 100 }).ok).toBe(false);
    expect(positionSize({ capital: 100_000, riskPct: 1, entry: 100, stop: 105 }).direction).toBe("short");
  });

  it("allows fractional shares when asked", () => {
    const r = positionSize({ capital: 1000, riskPct: 1, entry: 300, stop: 290, allowFractional: true });
    expect(r.qty).toBe(1);
    const t = positionSize({ capital: 1000, riskPct: 1, entry: 300, stop: 200, allowFractional: true });
    expect(t.qty).toBe(0.1);
  });
});
