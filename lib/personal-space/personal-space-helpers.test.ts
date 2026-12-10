import { describe, expect, it } from "vitest";
import type { BookRow, LifeEntryRow } from "../db/schema-types";
import { buildHeatmap, weekdayRates } from "./habit-heatmap";
import { buildArchive, excerpt, labelCounts, parseInline, parseMarkdown, readingMinutes } from "./journal";
import { groupShelves, packShelves, spineStyle } from "./library";
import { daysUntil, parseItinerary, tripNights, tripPhase, travelStats } from "./travel";

const TODAY = "2026-12-09";

function trip(over: Partial<LifeEntryRow>): LifeEntryRow {
  return {
    id: Math.random().toString(36),
    user_id: "u",
    category: "travel",
    title: "Trip",
    note: null,
    done: false,
    location: null,
    start_date: null,
    end_date: null,
    cost: null,
    photo_url: null,
    price: null,
    link: null,
    priority: null,
    category_tag: null,
    target_date: null,
    created_at: "2026-01-01T00:00:00Z",
    ...over,
  };
}

function book(over: Partial<BookRow>): BookRow {
  return {
    id: "b1",
    user_id: "u",
    title: "Atomic Habits",
    author: "James Clear",
    status: null,
    rating: null,
    review: null,
    key_takeaway: null,
    genre: null,
    current_page: null,
    total_pages: null,
    finished_at: null,
    cover_url: null,
    created_at: "2026-01-01T00:00:00Z",
    ...over,
  };
}

describe("journal helpers", () => {
  it("reading time rounds and never shows 0 for real text", () => {
    expect(readingMinutes("")).toBe(0);
    expect(readingMinutes("one two three")).toBe(1);
    expect(readingMinutes(Array(660).fill("w").join(" "))).toBe(3);
  });

  it("excerpt strips markdown and cuts on a word", () => {
    expect(excerpt("## Hello\n**big** day")).toBe("Hello big day");
    const out = excerpt("alpha beta gamma delta epsilon", 14);
    expect(out.endsWith("…")).toBe(true);
    expect(out).toBe("alpha beta…");
  });

  it("archive groups newest year and month first", () => {
    const a = buildArchive(["2025-03-02T10:00:00Z", "2026-01-05T10:00:00Z", "2026-07-01T10:00:00Z", "2026-07-20T10:00:00Z"]);
    expect(a.map((y) => y.year)).toEqual([2026, 2025]);
    expect(a[0].count).toBe(3);
    expect(a[0].months[0]).toEqual({ month: 6, count: 2 });
  });

  it("label counts sort by use", () => {
    expect(labelCounts(["Life", "Family", "Life", null])).toEqual([
      ["Life", 2],
      ["Family", 1],
    ]);
  });

  it("parses inline bold and italic", () => {
    expect(parseInline("a **b** *c*")).toEqual([
      { kind: "text", text: "a " },
      { kind: "bold", text: "b" },
      { kind: "text", text: " " },
      { kind: "italic", text: "c" },
    ]);
  });

  it("parses the markdown subset into blocks", () => {
    const blocks = parseMarkdown("## Title\nline one\nline two\n\n- a\n- b\n> quote\n---\n### Sub");
    expect(blocks.map((b) => b.kind)).toEqual(["h2", "p", "ul", "quote", "hr", "h3"]);
    expect(blocks[1]).toEqual({ kind: "p", spans: [{ kind: "text", text: "line one line two" }] });
  });
});

describe("travel helpers", () => {
  it("classifies trips by dates and visited flag", () => {
    expect(tripPhase(trip({ done: true, start_date: "2027-01-01" }), TODAY)).toBe("past");
    expect(tripPhase(trip({ start_date: "2026-11-01", end_date: "2026-11-05" }), TODAY)).toBe("past");
    expect(tripPhase(trip({ start_date: "2026-12-08", end_date: "2026-12-12" }), TODAY)).toBe("ongoing");
    expect(tripPhase(trip({ start_date: "2027-02-01" }), TODAY)).toBe("upcoming");
    expect(tripPhase(trip({}), TODAY)).toBe("bucket");
  });

  it("counts nights and days until", () => {
    expect(tripNights("2026-01-01", "2026-01-04")).toBe(3);
    expect(tripNights("2026-01-04", "2026-01-01")).toBeNull();
    expect(daysUntil("2026-12-19", TODAY)).toBe(10);
  });

  it("parses a day-by-day itinerary from the note", () => {
    const it = parseItinerary("Honeymoon trip\nDay 1: Arrive Kyoto\n- Check in\n- Gion walk\nday 2 - Arashiyama\nBamboo grove");
    expect(it.intro).toEqual(["Honeymoon trip"]);
    expect(it.days).toEqual([
      { label: "Day 1 · Arrive Kyoto", items: ["Check in", "Gion walk"] },
      { label: "Day 2 · Arashiyama", items: ["Bamboo grove"] },
    ]);
  });

  it("stats count only taken trips for places, nights and spend", () => {
    const s = travelStats(
      [
        trip({ done: true, location: "Goa", start_date: "2026-03-01", end_date: "2026-03-04", cost: 30000 }),
        trip({ done: true, location: "goa", cost: 10000 }),
        trip({ start_date: "2027-05-01", cost: 99999 }),
        trip({}),
      ],
      TODAY,
    );
    expect(s).toEqual({ trips: 2, places: 1, nights: 3, spent: 40000, upcoming: 1, bucket: 1 });
  });
});

describe("library helpers", () => {
  it("gives a book the same spine every time, sized by its pages", () => {
    const a = spineStyle(book({ total_pages: 600 }));
    expect(spineStyle(book({ total_pages: 600 }))).toEqual(a);
    expect(a.width).toBeGreaterThan(spineStyle(book({ total_pages: 120 })).width);
    expect(a.width).toBeLessThanOrEqual(58);
  });

  it("packs spines into rows that fit", () => {
    const rows = packShelves([30, 30, 30, 30], (w) => w, 70, 0);
    expect(rows).toEqual([
      [30, 30],
      [30, 30],
    ]);
    expect(packShelves([200], (w) => w, 70)).toEqual([[200]]);
  });

  it("groups shelves by status in library order", () => {
    const shelves = groupShelves(
      [book({ id: "1", status: "finished" }), book({ id: "2", status: "reading" }), book({ id: "3" })],
      "status",
    );
    expect(shelves.map((s) => s.key)).toEqual(["reading", "finished", "none"]);
  });
});

describe("habit heatmap", () => {
  it("builds Monday-first weeks ending this week, future days blank", () => {
    // 2026-12-09 is a Wednesday
    const cols = buildHeatmap(["2026-12-08", "2026-12-01"], TODAY, 2, "daily");
    expect(cols).toHaveLength(2);
    expect(cols[1][0].date).toBe("2026-12-07");
    expect(cols[1][1].level).toBe(1);
    expect(cols[1][3].level).toBe(-1);
    expect(cols[0][1]).toEqual({ date: "2026-12-01", level: 1 });
  });

  it("lights a whole week for a weekly habit", () => {
    const cols = buildHeatmap(["2026-11-30"], TODAY, 2, "weekly");
    expect(cols[0].every((c) => c.level === 1)).toBe(true);
  });

  it("weekday rates", () => {
    const rates = weekdayRates(["2026-12-07"], "2026-12-07", "2026-12-13");
    expect(rates[0]).toBe(1);
    expect(rates[1]).toBe(0);
  });
});
