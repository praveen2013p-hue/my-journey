import { describe, expect, it } from "vitest";
import { formatIndianNumber, groupIndian, parseIndianNumber, reformatWithCaret } from "./indian-number";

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
