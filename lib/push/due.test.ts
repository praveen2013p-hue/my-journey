import { describe, expect, it } from "vitest";
import { daysUntil, sipDueMessages, stopLossMessages, vaultDueMessages } from "./due";

describe("push due messages", () => {
  it("counts days across month ends", () => {
    expect(daysUntil("2027-01-02", "2026-12-30")).toBe(3);
  });

  it("reminds on 7, 3, 1 and 0 days, nothing else", () => {
    const mk = (due: string) => [{ id: "a", title: "LIC", institution: "LIC", due_date: due }];
    for (const [due, expected] of [["2026-12-25", 1], ["2026-12-21", 1], ["2026-12-19", 1], ["2026-12-18", 1], ["2026-12-23", 0], ["2026-12-17", 0]] as const) {
      expect(vaultDueMessages(mk(due), "2026-12-18")).toHaveLength(expected);
    }
  });

  it("skips vault items without a due date", () => {
    expect(vaultDueMessages([{ id: "a", title: "x", institution: "", due_date: null }], "2026-12-18")).toEqual([]);
  });

  it("clamps SIP day 31 to the last day of a short month", () => {
    const h = [{ id: "s", scheme_name: "Fund", sip_amount: 5000, sip_day: 31, status: "active" }];
    expect(sipDueMessages(h, "2027-04-30")).toHaveLength(1);
    expect(sipDueMessages(h, "2027-04-29")).toHaveLength(1);
    expect(sipDueMessages(h, "2027-04-20")).toHaveLength(0);
  });

  it("ignores paused SIPs", () => {
    expect(sipDueMessages([{ id: "s", scheme_name: "F", sip_amount: 1, sip_day: 18, status: "paused" }], "2026-12-18")).toEqual([]);
  });

  it("flags only trades at or under their stop", () => {
    const trades = [
      { id: "1", ticker: "AAA", stop_loss: 100 },
      { id: "2", ticker: "BBB", stop_loss: 100 },
      { id: "3", ticker: "CCC", stop_loss: null },
    ];
    const prices = new Map([["AAA", 99], ["BBB", 101], ["CCC", 1]]);
    const out = stopLossMessages(trades, prices, "2026-12-18");
    expect(out.map((o) => o.key)).toEqual(["stop:1:2026-12-18"]);
  });
});
