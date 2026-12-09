import { describe, expect, it } from "vitest";
import { maskAmounts, maskBareNumberAfterSymbol } from "./privacy";

describe("maskAmounts", () => {
  it.each([
    ["₹1,23,456", "₹••••"],
    ["−₹4,500", "−₹••••"],
    ["-₹4.79 Cr", "-₹••••"],
    ["₹47.9 L", "₹••••"],
    ["₹85.2K", "₹••••"],
    ["$12,300.50", "$••••"],
    ["Net worth ₹4.79 Cr, up 12.4%", "Net worth ₹••••, up 12.4%"],
    ["₹50,000/mo SIP", "₹••••/mo SIP"],
  ])("%s -> %s", (input, out) => {
    expect(maskAmounts(input)).toBe(out);
  });

  it("leaves percentages and plain numbers alone", () => {
    for (const s of ["+12.4%", "−3.1%", "XIRR 14.2%", "42 trades", "1.85×", "Win rate 55%"]) {
      expect(maskAmounts(s)).toBe(s);
    }
  });
});

describe("maskBareNumberAfterSymbol", () => {
  it("masks a number rendered as its own node after ₹", () => {
    expect(maskBareNumberAfterSymbol("Target: ₹", "2,50,000")).toBe("••••");
    expect(maskBareNumberAfterSymbol("a ₹", "12,000/mo")).toBe("••••/mo");
  });
  it("ignores numbers that don't follow a currency symbol", () => {
    expect(maskBareNumberAfterSymbol("Assumes ", "12")).toBeNull();
    expect(maskBareNumberAfterSymbol("₹", "hello")).toBeNull();
  });
});
