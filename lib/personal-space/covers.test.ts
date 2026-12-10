import { describe, expect, it } from "vitest";
import {
  largeCoverUrl,
  normaliseCoverUrl,
  parseGoogleBooks,
  parseOpenLibrary,
} from "./covers";

describe("normaliseCoverUrl", () => {
  it("keeps https links and upgrades http", () => {
    expect(
      normaliseCoverUrl("https://covers.openlibrary.org/b/id/1-M.jpg"),
    ).toBe("https://covers.openlibrary.org/b/id/1-M.jpg");
    expect(normaliseCoverUrl(" http://books.google.com/x?id=1 ")).toBe(
      "https://books.google.com/x?id=1",
    );
  });
  it("rejects anything that is not a plain web link", () => {
    for (const bad of [
      "javascript:alert(1)",
      "data:image/png;base64,AA",
      "not a url",
      "",
      null,
      42,
      "https://u:p@x.com/a.jpg",
    ]) {
      expect(normaliseCoverUrl(bad)).toBeNull();
    }
    expect(normaliseCoverUrl(`https://x.com/${"a".repeat(700)}`)).toBeNull();
  });
});

describe("cover sources", () => {
  it("reads Open Library cover ids, skipping docs without one", () => {
    expect(
      parseOpenLibrary({
        docs: [{ cover_i: 5 }, {}, { cover_i: 5 }, { cover_i: 9 }],
      }),
    ).toEqual([
      {
        url: "https://covers.openlibrary.org/b/id/5-M.jpg",
        source: "openlibrary",
      },
      {
        url: "https://covers.openlibrary.org/b/id/9-M.jpg",
        source: "openlibrary",
      },
    ]);
    expect(parseOpenLibrary(null)).toEqual([]);
  });
  it("reads Google Books thumbnails as https without the page curl", () => {
    const out = parseGoogleBooks({
      items: [
        {
          volumeInfo: {
            imageLinks: {
              thumbnail: "http://books.google.com/c?id=1&zoom=1&edge=curl",
            },
          },
        },
        { volumeInfo: {} },
      ],
    });
    expect(out).toEqual([
      { url: "https://books.google.com/c?id=1&zoom=1", source: "google" },
    ]);
  });
  it("asks Open Library for the large size in the open-book view", () => {
    expect(largeCoverUrl("https://covers.openlibrary.org/b/id/5-M.jpg")).toBe(
      "https://covers.openlibrary.org/b/id/5-L.jpg",
    );
    expect(largeCoverUrl("https://books.google.com/c?id=1")).toBe(
      "https://books.google.com/c?id=1",
    );
  });
});
