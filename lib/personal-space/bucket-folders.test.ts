import { describe, expect, it } from "vitest";
import type { LifeEntryRow } from "@/lib/db/schema-types";
import {
  UNSORTED,
  bucketFolders,
  folderNameProblem,
  inFolder,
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

describe("bucket folders", () => {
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
  });
});
