import { describe, expect, it } from "vitest";
import { daysBetween } from "./trade-stats";

describe("daysBetween", () => {
  it("counts whole days between two yyyy-mm-dd dates", () => {
    expect(daysBetween("2026-11-01", "2026-11-11")).toBe(10);
  });
  it("never goes negative", () => {
    expect(daysBetween("2026-11-11", "2026-11-01")).toBe(0);
  });
});
