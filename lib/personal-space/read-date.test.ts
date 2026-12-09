import type { BookRow } from "@/lib/db/schema-types";
import { booksPerYear, yearShelves } from "./library";
import { describe, expect, it } from "vitest";
import {
  decodeReadDate,
  encodeReadDate,
  isValidReadDate,
  readDateLabel,
  readYear,
} from "./read-date";

describe("book read dates", () => {
  it("round-trips year, month and exact-day precision", () => {
    expect(decodeReadDate(encodeReadDate(2019))).toEqual({
      year: 2019,
      month: null,
      day: null,
      precision: "year",
    });
    expect(decodeReadDate(encodeReadDate(2019, 3))).toEqual({
      year: 2019,
      month: 3,
      day: null,
      precision: "month",
    });
    expect(decodeReadDate(encodeReadDate(2019, 3, 12))).toEqual({
      year: 2019,
      month: 3,
      day: 12,
      precision: "day",
    });
  });

  it("reads Postgres' own formatting of the stored value", () => {
    expect(decodeReadDate("2019-01-01T12:00:01.001+00:00")?.precision).toBe(
      "year",
    );
    expect(decodeReadDate("2019-03-01 12:00:02.002+00")?.precision).toBe(
      "month",
    );
  });

  it("treats old automatic timestamps as an exact day in India", () => {
    expect(decodeReadDate("2026-03-04T20:15:33.412Z")).toEqual({
      year: 2026,
      month: 3,
      day: 5,
      precision: "day",
    });
    expect(readYear("2025-12-31T19:00:00.000Z")).toBe(2026);
  });

  it("labels each precision", () => {
    expect(readDateLabel(encodeReadDate(2019))).toBe("Read in 2019");
    expect(readDateLabel(encodeReadDate(2019, 3))).toBe("Read Mar 2019");
    expect(readDateLabel(encodeReadDate(2019, 3, 12))).toBe(
      "Finished 12 Mar 2019",
    );
    expect(readDateLabel(null)).toBeNull();
  });

  it("rejects junk and far-future dates", () => {
    const now = Date.parse("2026-12-09T00:00:00Z");
    expect(isValidReadDate(encodeReadDate(2019), now)).toBe(true);
    expect(isValidReadDate("2030-01-01T12:00:00Z", now)).toBe(false);
    expect(isValidReadDate("not a date", now)).toBe(false);
    expect(isValidReadDate(42, now)).toBe(false);
  });
});

describe("year shelves", () => {
  const b = (
    title: string,
    status: BookRow["status"],
    finished_at: string | null,
  ) =>
    ({ id: title, title, status, finished_at, total_pages: null }) as BookRow;
  const books = [
    b("Old one", "finished", encodeReadDate(2019)),
    b("March", "finished", encodeReadDate(2021, 3)),
    b("Jan", "finished", encodeReadDate(2021, 1, 9)),
    b("Year only", "finished", encodeReadDate(2021)),
    b("No date", "finished", null),
    b("Reading", "reading", null),
  ];

  it("groups finished books by year, newest first, undated last", () => {
    expect(
      yearShelves(books).map((s) => [s.label, s.books.map((x) => x.title)]),
    ).toEqual([
      ["2021", ["Jan", "March", "Year only"]],
      ["2019", ["Old one"]],
      ["Year not set", ["No date"]],
    ]);
  });

  it("counts books per year with gaps filled", () => {
    expect(booksPerYear(books)).toEqual([
      { year: 2019, count: 1 },
      { year: 2020, count: 0 },
      { year: 2021, count: 3 },
    ]);
  });
});
