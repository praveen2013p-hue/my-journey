import { describe, expect, it } from "vitest";
import { convertInrToUsd } from "./capital-fx";

describe("convertInrToUsd", () => {
  it("divides INR by the FX rate", () => {
    expect(convertInrToUsd(100_000, 100)).toBe(1000);
  });

  it("rounds to 2 decimal places", () => {
    expect(convertInrToUsd(1000, 3)).toBe(333.33);
  });

  it("is null for a non-finite input", () => {
    expect(convertInrToUsd(NaN, 83)).toBeNull();
    expect(convertInrToUsd(1000, NaN)).toBeNull();
  });

  it("is null for a zero or negative FX rate", () => {
    expect(convertInrToUsd(1000, 0)).toBeNull();
    expect(convertInrToUsd(1000, -5)).toBeNull();
  });
});
