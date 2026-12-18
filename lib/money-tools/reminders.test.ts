import { describe, expect, it } from "vitest";
import { daysBetween, nextDue, urgency } from "./reminders";

describe("nextDue", () => {
  it("monthly: this month if not passed, else next, clamped to short months", () => {
    const r = { frequency: "monthly" as const, day_of_month: 10, due_date: null };
    expect(nextDue(r, "2026-12-05")).toBe("2026-12-10");
    expect(nextDue(r, "2026-12-10")).toBe("2026-12-10");
    expect(nextDue(r, "2026-12-11")).toBe("2027-01-10");
    expect(nextDue({ ...r, day_of_month: 31 }, "2027-02-01")).toBe("2027-02-28");
  });
  it("yearly/quarterly roll forward from the anchor", () => {
    expect(nextDue({ frequency: "yearly", day_of_month: null, due_date: "2024-03-15" }, "2026-12-18")).toBe("2027-03-15");
    expect(nextDue({ frequency: "quarterly", day_of_month: null, due_date: "2026-01-20" }, "2026-12-18")).toBe("2027-01-20");
  });
  it("one time: null once passed", () => {
    expect(nextDue({ frequency: "one_time", day_of_month: null, due_date: "2026-12-01" }, "2026-12-18")).toBeNull();
    expect(nextDue({ frequency: "one_time", day_of_month: null, due_date: "2026-12-25" }, "2026-12-18")).toBe("2026-12-25");
  });
});

describe("urgency", () => {
  it("labels days away", () => {
    expect(daysBetween("2026-12-18", "2026-12-25")).toBe(7);
    expect(urgency(-1, 3)).toBe("overdue");
    expect(urgency(0, 3)).toBe("today");
    expect(urgency(3, 3)).toBe("soon");
    expect(urgency(4, 3)).toBe("later");
  });
});
