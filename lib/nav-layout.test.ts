import { describe, expect, it } from "vitest";
import { defaultNavLayout, isValidNavLayout, NAV_ITEM_IDS } from "./nav-layout";

const LABELS = { scanner: "Scanner", trading: "Trading", longTerm: "Investment", journals: "Journals", vault: "Family" };

describe("defaultNavLayout", () => {
  it("places every known nav item exactly once", () => {
    const layout = defaultNavLayout(LABELS);
    const allItemIds = layout.sections.flatMap((s) => s.itemIds);
    expect(allItemIds.sort()).toEqual([...NAV_ITEM_IDS].sort());
  });

  it("carries over the existing renameable labels instead of hardcoding them", () => {
    const layout = defaultNavLayout({ ...LABELS, scanner: "Screener" });
    expect(layout.sections.find((s) => s.id === "scanner")?.label).toBe("Screener");
  });

  it("is itself a valid layout", () => {
    expect(isValidNavLayout(defaultNavLayout(LABELS))).toBe(true);
  });
});

describe("isValidNavLayout", () => {
  it("rejects a non-object", () => {
    expect(isValidNavLayout(null)).toBe(false);
    expect(isValidNavLayout("nope")).toBe(false);
    expect(isValidNavLayout(42)).toBe(false);
  });

  it("rejects a layout missing an item", () => {
    const layout = defaultNavLayout(LABELS);
    layout.sections[0].itemIds = layout.sections[0].itemIds.slice(1);
    expect(isValidNavLayout(layout)).toBe(false);
  });

  it("rejects a layout with a duplicated item across two sections", () => {
    const layout = defaultNavLayout(LABELS);
    layout.sections[1].itemIds.push(layout.sections[0].itemIds[0]);
    expect(isValidNavLayout(layout)).toBe(false);
  });

  it("rejects an unknown item id", () => {
    const layout = defaultNavLayout(LABELS);
    (layout.sections[0].itemIds as string[]).push("not_a_real_item");
    expect(isValidNavLayout(layout)).toBe(false);
  });

  it("rejects a section with an empty label", () => {
    const layout = defaultNavLayout(LABELS);
    layout.sections[0].label = "   ";
    expect(isValidNavLayout(layout)).toBe(false);
  });

  it("rejects two sections sharing the same id", () => {
    const layout = defaultNavLayout(LABELS);
    layout.sections[1].id = layout.sections[0].id;
    expect(isValidNavLayout(layout)).toBe(false);
  });

  it("allows an empty section", () => {
    const layout = defaultNavLayout(LABELS);
    layout.sections.push({ id: "new-empty", label: "New section", itemIds: [] });
    expect(isValidNavLayout(layout)).toBe(true);
  });

  it("allows items reassigned to different sections, as long as every item appears exactly once", () => {
    const layout = defaultNavLayout(LABELS);
    const moved = layout.sections[0].itemIds.pop()!;
    layout.sections[1].itemIds.push(moved);
    expect(isValidNavLayout(layout)).toBe(true);
  });
});

describe("withAllNavItems", () => {
  it("adds a page missing from an older saved layout next to its default neighbour", async () => {
    const { withAllNavItems } = await import("./nav-layout");
    const layout = defaultNavLayout(LABELS);
    const trading = layout.sections.find((s) => s.id === "trading")!;
    trading.itemIds = trading.itemIds.filter((id) => id !== "zerodha");
    expect(isValidNavLayout(layout)).toBe(false);
    const fixed = withAllNavItems(layout);
    expect(isValidNavLayout(fixed)).toBe(true);
    expect(fixed.sections.find((s) => s.id === "trading")!.itemIds).toEqual(["us_market_business", "in_market_business", "zerodha"]);
  });

  it("leaves a complete layout untouched", async () => {
    const { withAllNavItems } = await import("./nav-layout");
    const layout = defaultNavLayout(LABELS);
    expect(withAllNavItems(layout)).toBe(layout);
  });
});
