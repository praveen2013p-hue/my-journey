import { describe, expect, it } from "vitest";
import { compactInr } from "./format-compact-inr";

describe("compactInr", () => {
  it("uses crore, lakh and thousand", () => {
    expect([compactInr(47894760), compactInr(4789476), compactInr(250000), compactInr(85200), compactInr(950), compactInr(-1500000)]).toEqual([
      "₹4.79 Cr",
      "₹47.9 L",
      "₹2.5 L",
      "₹85.2K",
      "₹950",
      "-₹15 L",
    ]);
  });
});
