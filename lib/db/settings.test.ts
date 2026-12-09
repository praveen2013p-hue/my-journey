import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { beforeEach, describe, expect, it } from "vitest";
import { __resetStoreForTests } from "./local-store";
import { getUserSettings, resolveNavLayout, setUserLabels, setUserNavLayout } from "./settings";
import { defaultNavLayout, NAV_ITEM_IDS } from "../nav-layout";

const STORE_PATH = path.join(os.tmpdir(), "my-journey-dev-store.json");

beforeEach(async () => {
  await __resetStoreForTests();
});

describe("getUserSettings", () => {
  it("creates a default row on first call, then only reads on later calls (no repeated writes)", async () => {
    const first = await getUserSettings("praveen@example.com");
    expect(first.theme).toBe("dark");
    const afterCreate = await fs.stat(STORE_PATH);

    await new Promise((resolve) => setTimeout(resolve, 10));
    await getUserSettings("praveen@example.com");
    await getUserSettings("praveen@example.com");
    const afterRepeatedReads = await fs.stat(STORE_PATH);

    // This is the exact bug that caused an infinite dev-server reload loop:
    // every page load calls getUserSettings, and if that always rewrites
    // the file, the write itself re-triggers Next's dev file watcher.
    expect(afterRepeatedReads.mtimeMs).toBe(afterCreate.mtimeMs);
  });

  it("defaults nav_long_term_label to 'Investment'", async () => {
    const settings = await getUserSettings("praveen@example.com");
    expect(settings.nav_long_term_label).toBe("Investment");
  });

  it("defaults nav_scanner_label to 'Scanner' and nav_trading_label to 'Trading'", async () => {
    const settings = await getUserSettings("praveen@example.com");
    expect(settings.nav_scanner_label).toBe("Scanner");
    expect(settings.nav_trading_label).toBe("Trading");
  });
});

describe("resolveNavLayout", () => {
  it("builds the default layout, seeded from the 5 pre-existing labels, when nav_layout is null", async () => {
    const settings = await getUserSettings("praveen@example.com");
    const layout = resolveNavLayout(settings);
    expect(settings.nav_layout).toBeNull();
    expect(layout.sections.find((s) => s.id === "scanner")?.label).toBe(settings.nav_scanner_label);
  });

  it("returns the saved layout once one has been set, ignoring the 5 old labels", async () => {
    const custom = defaultNavLayout({ scanner: "A", trading: "B", longTerm: "C", journals: "D", vault: "E" });
    await setUserNavLayout("praveen@example.com", custom);
    const settings = await getUserSettings("praveen@example.com");
    expect(resolveNavLayout(settings).sections.find((s) => s.id === "scanner")?.label).toBe("A");
  });
});

describe("setUserNavLayout", () => {
  it("rejects a layout missing a known nav item", async () => {
    const broken = defaultNavLayout({ scanner: "A", trading: "B", longTerm: "C", journals: "D", vault: "E" });
    broken.sections[0].itemIds = broken.sections[0].itemIds.slice(1);
    await expect(setUserNavLayout("praveen@example.com", broken)).rejects.toThrow();
  });

  it("accepts a layout with items moved into a different section, or a brand-new empty section", async () => {
    const layout = defaultNavLayout({ scanner: "A", trading: "B", longTerm: "C", journals: "D", vault: "E" });
    const moved = layout.sections[0].itemIds.pop()!;
    layout.sections.push({ id: "new", label: "New section", itemIds: [moved] });
    await setUserNavLayout("praveen@example.com", layout);
    const saved = resolveNavLayout(await getUserSettings("praveen@example.com"));
    expect(saved.sections.flatMap((s) => s.itemIds).sort()).toEqual([...NAV_ITEM_IDS].sort());
  });
});

describe("setUserLabels (private page names)", () => {
  it("saves names per user and keeps them when the sidebar layout is re-saved", async () => {
    await setUserLabels("praveen@example.com", { vault: "Our Locker", bogus: "x" });
    const layout = resolveNavLayout(await getUserSettings("praveen@example.com"));
    expect(layout.labels).toEqual({ vault: "Our Locker" });

    await setUserNavLayout("praveen@example.com", { sections: [...layout.sections].reverse() });
    expect(resolveNavLayout(await getUserSettings("praveen@example.com")).labels).toEqual({ vault: "Our Locker" });

    // another login never sees them
    expect(resolveNavLayout(await getUserSettings("spouse@example.com")).labels).toBeUndefined();

    await setUserLabels("praveen@example.com", {});
    expect(resolveNavLayout(await getUserSettings("praveen@example.com")).labels).toBeUndefined();
  });
});
