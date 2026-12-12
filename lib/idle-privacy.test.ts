import { describe, expect, it } from "vitest";
import { shouldHide } from "./idle-privacy";

describe("shouldHide", () => {
  it("hides after the chosen minutes", () => {
    expect(shouldHide(5 * 60_000, 5)).toBe(true);
    expect(shouldHide(5 * 60_000 - 1, 5)).toBe(false);
  });
  it("never hides when set to 0", () => {
    expect(shouldHide(10 * 60 * 60_000, 0)).toBe(false);
  });
});
