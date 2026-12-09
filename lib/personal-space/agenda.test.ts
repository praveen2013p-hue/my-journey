import { describe, expect, it } from "vitest";
import type { LifeEntryRow } from "@/lib/db/schema-types";
import { buildAgenda, groupAgenda, relativeDays } from "./agenda";

function e(p: Partial<LifeEntryRow>): LifeEntryRow {
  return {
    id: p.title,
    done: false,
    start_date: null,
    end_date: null,
    target_date: null,
    location: null,
    category_tag: null,
    ...p,
  } as LifeEntryRow;
}

const today = "2026-12-09";

describe("home agenda", () => {
  const agenda = buildAgenda(
    {
      travel: [
        e({ title: "Goa", start_date: "2026-12-20", location: "Goa" }),
        e({
          title: "Under way",
          start_date: "2026-12-05",
          end_date: "2026-12-12",
        }),
        e({
          title: "Old trip",
          start_date: "2026-01-01",
          end_date: "2026-01-05",
        }),
        e({ title: "Bucket", start_date: null }),
      ],
      next_action: [
        e({ title: "Renew passport", target_date: "2026-12-01" }),
        e({ title: "Done one", target_date: "2026-12-10", done: true }),
      ],
      financial_plan: [
        e({ title: "House", target_date: "2030-04-01", category_tag: "Home" }),
      ],
      dream: [e({ title: "Today dream", target_date: today })],
      life: [e({ title: "Journal post", target_date: "2026-12-11" })],
    },
    today,
  );

  it("sorts by date and skips done, undated, past trips and journal posts", () => {
    expect(agenda.map((a) => a.title)).toEqual([
      "Renew passport",
      "Today dream",
      "Under way",
      "Goa",
      "House",
    ]);
  });

  it("shows a trip under way by its return date", () => {
    const t = agenda.find((a) => a.title === "Under way")!;
    expect([t.what, t.date, t.days]).toEqual(["Trip ends", "2026-12-12", 3]);
  });

  it("groups into overdue, today, week, month, later", () => {
    expect(groupAgenda(agenda).map(([g, l]) => [g, l.length])).toEqual([
      ["overdue", 1],
      ["today", 1],
      ["week", 1],
      ["month", 1],
      ["later", 1],
    ]);
  });

  it("words relative days", () => {
    expect([
      relativeDays(0),
      relativeDays(1),
      relativeDays(-3),
      relativeDays(11),
      relativeDays(120),
    ]).toEqual([
      "today",
      "tomorrow",
      "3 days ago",
      "in 11 days",
      "in 4 months",
    ]);
  });
});
