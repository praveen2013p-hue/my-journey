import { describe, expect, it } from "vitest";
import {
  formatDecimalForInput,
  formatIndianNumber,
  groupDigits,
  groupIndian,
  parseIndianNumber,
  reformatDecimalWithCaret,
  reformatWithCaret,
} from "./indian-number";

describe("Indian digit grouping", () => {
  it("groups thousands, lakhs and crores", () => {
    expect(groupIndian("999")).toBe("999");
    expect(groupIndian("1000")).toBe("1,000");
    expect(groupIndian("100000")).toBe("1,00,000");
    expect(groupIndian("1234567")).toBe("12,34,567");
    expect(groupIndian("123456789")).toBe("12,34,56,789");
    expect(formatIndianNumber(50000000)).toBe("5,00,00,000");
    expect(formatIndianNumber(1234.6)).toBe("1,235");
  });

  it("reads typed text back, ignoring ₹ and commas", () => {
    expect(parseIndianNumber("₹ 12,34,567")).toBe(1234567);
    expect(parseIndianNumber("")).toBeNull();
  });

  it("keeps the cursor after the same digit while typing", () => {
    // typing a 5th digit at the end of "1,234" -> "12345|"
    expect(reformatWithCaret("1,2345", 6)).toEqual({ text: "12,345", caret: 6, value: 12345 });
    // inserting "9" after the first digit of "12,345": "19|2,345"
    expect(reformatWithCaret("192,345", 2)).toEqual({ text: "1,92,345", caret: 3, value: 192345 });
    // deleting everything
    expect(reformatWithCaret("", 0)).toEqual({ text: "", caret: 0, value: null });
    // leading zeros collapse
    expect(reformatWithCaret("05", 2).text).toBe("5");
  });
});

describe("decimal input formatting", () => {
  it("groups by market", () => {
    expect(groupDigits("1234567", "IN")).toBe("12,34,567");
    expect(groupDigits("1234567", "US")).toBe("1,234,567");
  });
  it("formats numbers for the box", () => {
    expect(formatDecimalForInput(123456.5, "IN")).toBe("1,23,456.5");
    expect(formatDecimalForInput(2512.4, "IN")).toBe("2,512.4");
    expect(formatDecimalForInput(10, "IN")).toBe("10");
    expect(formatDecimalForInput(null, "IN")).toBe("");
  });
  it("re-groups as you type and keeps the decimals", () => {
    expect(reformatDecimalWithCaret("123456", 6, { market: "IN" })).toEqual({ text: "1,23,456", caret: 8, value: 123456 });
    expect(reformatDecimalWithCaret("1,23,456.", 9, { market: "IN" })).toEqual({ text: "1,23,456.", caret: 9, value: 123456 });
    expect(reformatDecimalWithCaret("1,23,456.759", 12, { market: "IN" })).toEqual({ text: "1,23,456.75", caret: 11, value: 123456.75 });
    expect(reformatDecimalWithCaret(".5", 2, { market: "IN" })).toEqual({ text: "0.5", caret: 3, value: 0.5 });
    expect(reformatDecimalWithCaret("1.2.3", 5, { market: "US" }).text).toBe("1.23");
  });
  it("keeps the caret in the whole part", () => {
    // typed a 9 after the first digit of 1,000
    const r = reformatDecimalWithCaret("19,000", 2, { market: "IN" });
    expect(r.text).toBe("19,000");
    expect(r.caret).toBe(2);
  });
  it("allows whole numbers only when maxDecimals is 0", () => {
    expect(reformatDecimalWithCaret("12.5", 4, { market: "IN", maxDecimals: 0 }).value).toBe(125);
  });
  it("empty is null", () => {
    expect(reformatDecimalWithCaret("", 0, { market: "IN" }).value).toBeNull();
  });
});
