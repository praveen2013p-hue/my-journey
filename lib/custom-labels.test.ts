import { describe, expect, it } from "vitest";
import { DEFAULT_LABELS, labelFor, sanitizeLabels, TITLE_TO_KEY } from "./custom-labels";

describe("custom labels", () => {
  it("covers every page with a built-in name", () => {
    expect(DEFAULT_LABELS.vault).toBe("Family Vault");
    expect(TITLE_TO_KEY["Indian Market Business"]).toBe("in_market_business");
    expect(TITLE_TO_KEY.Settings).toBe("settings");
  });

  it("keeps known, changed, trimmed names only", () => {
    expect(
      sanitizeLabels({
        vault: "  Our   Locker ",
        nps: "NPS",
        hacker: "x",
        breakouts: "",
        sectors: 5,
        net_worth: "a".repeat(60),
      }),
    ).toEqual({ vault: "Our Locker", net_worth: "a".repeat(40) });
    expect(sanitizeLabels(null)).toEqual({});
    expect(sanitizeLabels(["x"])).toEqual({});
  });

  it("falls back to the built-in name", () => {
    expect(labelFor({ vault: "Locker" }, "vault")).toBe("Locker");
    expect(labelFor(undefined, "nps")).toBe("NPS");
  });
});
