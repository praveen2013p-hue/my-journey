import { describe, expect, it } from "vitest";
import type { LifeEntryRow } from "@/lib/db/schema-types";
import {
  UNSORTED,
  allFolderPaths,
  bucketFolders,
  childFolders,
  cleanFolderName,
  displayPath,
  folderNameProblem,
  folderOf,
  inFolder,
  isWithin,
  moveTargets,
  rebasePath,
} from "./bucket-folders";

function place(id: string, tag: string | null): LifeEntryRow {
  return { id, title: id, category: "travel", category_tag: tag } as LifeEntryRow;
}

const places = [
  place("goa", "India"),
  place("ladakh", "india "),
  place("paris", "Europe"),
  place("misc", null),
];

describe("bucket folders (one level, as before nesting)", () => {
  it("groups by folder, case-insensitive, biggest first, Unsorted last", () => {
    const f = bucketFolders(places, ["Trekking", "europe"]);
    expect(f.map((x) => [x.name, x.count])).toEqual([
      ["India", 2],
      ["Europe", 1],
      ["Trekking", 0],
      [UNSORTED, 1],
    ]);
  });

  it("filters places by folder", () => {
    expect(inFolder(places, "INDIA").map((p) => p.id)).toEqual(["goa", "ladakh"]);
    expect(inFolder(places, UNSORTED).map((p) => p.id)).toEqual(["misc"]);
  });

  it("validates new and renamed folder names", () => {
    expect(folderNameProblem("  ", [])).toMatch(/name/);
    expect(folderNameProblem("unsorted", [])).toMatch(/kept/);
    expect(folderNameProblem("india", ["India"])).toMatch(/exists/);
    expect(folderNameProblem("INDIA", ["India"], "India")).toBeNull();
    expect(folderNameProblem("Trekking", ["India"])).toBeNull();
    expect(folderNameProblem("a/b", [])).toMatch(/\//);
    // Unsorted is only reserved at the top level.
    expect(folderNameProblem("Unsorted", [], undefined, false)).toBeNull();
  });
});

describe("nested folders", () => {
  const nested = [
    place("munnar", "India/Kerala/Munnar"),
    place("alleppey", "India / Kerala"),
    place("goa", "India"),
    place("ebc", "Trek/Himalaya"),
    place("loose", null),
  ];

  it("reads paths and keeps old one-level tags working", () => {
    expect(folderOf(place("x", " India /  Kerala "))).toBe("India/Kerala");
    expect(folderOf(place("x", "India"))).toBe("India");
    expect(folderOf(place("x", " / "))).toBeNull();
    expect(displayPath("India/Kerala")).toBe("India › Kerala");
    expect(cleanFolderName("a/b")).toBe("a b");
  });

  it("lists every folder including parents and saved empty ones", () => {
    expect(allFolderPaths(nested, ["india/Tamil Nadu", "Unsorted"])).toEqual([
      "India",
      "India/Kerala",
      "India/Kerala/Munnar",
      "India/Tamil Nadu",
      "Trek",
      "Trek/Himalaya",
    ]);
  });

  it("counts a folder's places including sub-folders", () => {
    const all = allFolderPaths(nested, []);
    const top = childFolders(nested, all, null);
    expect(top.map((f) => [f.name, f.count, f.subfolders])).toEqual([
      ["India", 3, 1],
      ["Trek", 1, 1],
      [UNSORTED, 1, 0],
    ]);
    const kerala = childFolders(nested, all, "India");
    expect(kerala.map((f) => [f.path, f.count])).toEqual([["India/Kerala", 2]]);
    expect(inFolder(nested, "india/kerala").map((p) => p.id)).toEqual([
      "munnar",
      "alleppey",
    ]);
  });

  it("matches whole segments only", () => {
    expect(isWithin("India/Kerala", "India")).toBe(true);
    expect(isWithin("Indiana", "India")).toBe(false);
    expect(isWithin("India", "India/Kerala")).toBe(false);
  });

  it("rebases paths for rename, move and delete", () => {
    // rename Kerala -> God's Own Country
    expect(rebasePath("India/Kerala/Munnar", "India/Kerala", "India/GOC")).toBe(
      "India/GOC/Munnar",
    );
    // move Kerala to top level
    expect(rebasePath("India/Kerala", "India/Kerala", "Kerala")).toBe("Kerala");
    // delete Kerala: contents move up one level
    expect(rebasePath("India/Kerala/Munnar", "India/Kerala", null)).toBe(
      "India/Munnar",
    );
    expect(rebasePath("India/Kerala", "India/Kerala", null)).toBe("India");
    expect(rebasePath("India", "India", null)).toBeNull();
    // outside the folder: unchanged
    expect(rebasePath("Trek", "India", null)).toBe("Trek");
  });

  it("won't move a folder inside itself", () => {
    const all = allFolderPaths(nested, []);
    expect(moveTargets(all, "India")).toEqual(["Trek", "Trek/Himalaya"]);
  });
});
