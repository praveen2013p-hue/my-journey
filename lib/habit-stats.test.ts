import { describe, expect, it } from "vitest";
import { computeHabitStats, periodKeyFor, weekKeyFor } from "./habit-stats";
import type { HabitRow } from "./db/schema-types";

function habit(overrides: Partial<HabitRow> = {}): HabitRow {
  return {
    id: "h1",
    user_id: "u",
    name: "Read",
    frequency: "daily",
    created_at: "2026-01-01T00:00:00.000Z",
    archived: false,
    ...overrides,
  };
}

describe("weekKeyFor", () => {
  it("returns the Monday of the week for a mid-week date", () => {
    expect(weekKeyFor("2026-01-15")).toBe("2026-01-12"); // Thursday -> that week's Monday
  });

  it("returns the date itself when it's already a Monday", () => {
    expect(weekKeyFor("2026-01-12")).toBe("2026-01-12");
  });

  it("rolls a Sunday back to the Monday 6 days earlier, not forward", () => {
    expect(weekKeyFor("2026-01-18")).toBe("2026-01-12");
  });
});

describe("periodKeyFor", () => {
  it("is the date itself for a daily habit", () => {
    expect(periodKeyFor("2026-01-15", "daily")).toBe("2026-01-15");
  });

  it("is the week's Monday for a weekly habit", () => {
    expect(periodKeyFor("2026-01-15", "weekly")).toBe("2026-01-12");
  });
});

describe("computeHabitStats - daily", () => {
  it("counts a streak of consecutive completed days ending today", () => {
    const stats = computeHabitStats(habit(), ["2026-01-13", "2026-01-14", "2026-01-15"], "2026-01-15");
    expect(stats.currentStreak).toBe(3);
    expect(stats.doneThisPeriod).toBe(true);
  });

  it("doesn't zero the streak just because today isn't done yet - counts up to yesterday", () => {
    const stats = computeHabitStats(habit(), ["2026-01-13", "2026-01-14"], "2026-01-15");
    expect(stats.currentStreak).toBe(2);
    expect(stats.doneThisPeriod).toBe(false);
  });

  it("is 0 when yesterday was missed, even if today is done (streak restarts)", () => {
    const stats = computeHabitStats(habit(), ["2026-01-10", "2026-01-15"], "2026-01-15");
    expect(stats.currentStreak).toBe(1);
  });

  it("finds the best streak even when it isn't the most recent one", () => {
    const stats = computeHabitStats(
      habit(),
      ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04", "2026-01-10"],
      "2026-01-15",
    );
    expect(stats.bestStreak).toBe(4);
    expect(stats.currentStreak).toBe(0);
  });

  it("is 0/0 with no completions at all", () => {
    const stats = computeHabitStats(habit(), [], "2026-01-15");
    expect(stats.currentStreak).toBe(0);
    expect(stats.bestStreak).toBe(0);
  });

  it("computes a 30-day completion rate, clamped to the habit's own created_at", () => {
    // Created today - only today is an "applicable" day in the 30-day window.
    const h = habit({ created_at: "2026-01-15T00:00:00.000Z" });
    const stats = computeHabitStats(h, ["2026-01-15"], "2026-01-15");
    expect(stats.completionRatePct).toBe(100);
  });

  it("completion rate reflects a partial hit rate, denominator clamped to days the habit has existed", () => {
    const h = habit({ created_at: "2026-01-01T00:00:00.000Z" });
    // Habit has existed for 15 applicable days (Jan 1-15) within the 30-day
    // window; 2 of those 15 are completed.
    const stats = computeHabitStats(h, ["2026-01-14", "2026-01-15"], "2026-01-15");
    expect(stats.completionRatePct).toBeCloseTo((2 / 15) * 100, 6);
  });
});

describe("computeHabitStats - weekly", () => {
  it("counts a streak of consecutive completed weeks", () => {
    const h = habit({ frequency: "weekly", created_at: "2025-12-01T00:00:00.000Z" });
    // Weeks of Dec 29, Jan 5, Jan 12 (Mondays) all completed; today is in the Jan 12 week.
    const stats = computeHabitStats(h, ["2025-12-29", "2026-01-05", "2026-01-12"], "2026-01-15");
    expect(stats.currentStreak).toBe(3);
    expect(stats.doneThisPeriod).toBe(true);
  });

  it("doesn't zero the streak just because this week isn't done yet", () => {
    const h = habit({ frequency: "weekly", created_at: "2025-12-01T00:00:00.000Z" });
    const stats = computeHabitStats(h, ["2026-01-05"], "2026-01-15");
    expect(stats.currentStreak).toBe(1);
    expect(stats.doneThisPeriod).toBe(false);
  });
});
