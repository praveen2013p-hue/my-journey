import { describe, expect, it } from "vitest";
import { dayDate, emptyPlan, joinTripNote, planBudget, sortedItems, splitTripNote, tripDayCount, type TripPlan } from "./trip-plan";

const plan: TripPlan = {
  v: 1,
  travellers: 2,
  detail: "detailed",
  days: [
    {
      id: "a",
      title: "Arrive",
      stay: { name: "Hotel", cost: 4000, booked: true },
      items: [
        { id: "2", kind: "activity", time: "16:00", title: "Beach", cost: 0 },
        { id: "1", kind: "transport", time: "06:30", title: "Flight", mode: "flight", from: "BLR", to: "GOI", cost: 9000, booked: true },
        { id: "3", kind: "food", time: "", title: "Dinner", cost: 1500 },
      ],
    },
    { id: "b", title: "Home", stay: null, items: [{ id: "4", kind: "transport", time: "18:00", title: "Train", mode: "train", cost: 1200 }] },
  ],
};

describe("trip plan", () => {
  it("round-trips through the note, keeping the free-text notes", () => {
    const note = joinTripNote("Pack sunscreen", plan);
    const back = splitTripNote(note);
    expect(back.notes).toBe("Pack sunscreen");
    expect(back.plan).toMatchObject({ travellers: 2, days: [{ title: "Arrive", stay: { name: "Hotel", cost: 4000 } }, { stay: null }] });
    expect(planBudget(back.plan!)).toEqual(planBudget(plan));
    // stable once normalised
    expect(splitTripNote(joinTripNote(back.notes, back.plan)).plan).toEqual(back.plan);
  });

  it("reads a plain old note and an unreadable plan as notes only", () => {
    expect(splitTripNote("Day 1: Goa")).toEqual({ notes: "Day 1: Goa", plan: null });
    expect(splitTripNote("x\n---trip-plan---\n{oops").plan).toBeNull();
    expect(joinTripNote("", emptyPlan())).toBeNull();
  });

  it("totals the budget by kind, day, person and what is booked", () => {
    const b = planBudget(plan);
    expect(b.total).toBe(15700);
    expect(b.byKind).toEqual({ transport: 10200, stay: 4000, activity: 0, food: 1500, other: 0 });
    expect(b.perDay).toEqual([14500, 1200]);
    expect(b.perPerson).toBe(7850);
    expect(b.booked).toBe(13000);
  });

  it("orders a day by time with untimed items last", () => {
    expect(sortedItems(plan.days[0].items).map((i) => i.id)).toEqual(["1", "2", "3"]);
  });

  it("works out day dates and trip length", () => {
    expect(dayDate("2026-12-30", 3)).toBe("2027-01-02");
    expect(tripDayCount("2026-12-24", "2026-12-28")).toBe(5);
    expect(tripDayCount(null, "2026-12-28")).toBe(0);
  });
});
