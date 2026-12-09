import { describe, expect, it } from "vitest";
import {
  goalHealth,
  inflate,
  monthsUntil,
  requiredMonthlySip,
  retirementPlan,
  shortRupees,
  sipFutureValue,
} from "./finance";
import { normaliseUrl, parseLinks, serializeLinks } from "./links";
import { buildDreamNote, dreamProgress, parseDreamNote } from "./milestones";

describe("links", () => {
  it("round-trips titled links and reads an old bare URL", () => {
    const s = serializeLinks([
      { title: "Hotel | booking", url: "https://booking.com/x" },
      { title: "", url: "https://www.lonelyplanet.com/japan" },
    ]);
    expect(s).toBe("Hotel - booking | https://booking.com/x\nlonelyplanet.com | https://www.lonelyplanet.com/japan");
    expect(parseLinks(s)).toEqual([
      { title: "Hotel - booking", url: "https://booking.com/x" },
      { title: "lonelyplanet.com", url: "https://www.lonelyplanet.com/japan" },
    ]);
    expect(parseLinks("https://example.com/a")).toEqual([{ title: "example.com", url: "https://example.com/a" }]);
  });

  it("never keeps non-http links", () => {
    expect(parseLinks("x | javascript:alert(1)")).toEqual([]);
    expect(serializeLinks([{ title: "x", url: "javascript:alert(1)" }])).toBeNull();
    expect(normaliseUrl("booking.com/x")).toBe("https://booking.com/x");
  });
});

describe("dream milestones", () => {
  it("splits the why from the checklist and rebuilds it", () => {
    const note = "To see the world.\n\n- [x] Get passport\n- [ ] Save ₹2L";
    const p = parseDreamNote(note);
    expect(p.why).toBe("To see the world.");
    expect(p.milestones).toEqual([
      { text: "Get passport", done: true },
      { text: "Save ₹2L", done: false },
    ]);
    expect(buildDreamNote(p.why, p.milestones)).toBe(note);
    expect(dreamProgress(p.milestones, false)).toBe(0.5);
    expect(dreamProgress([], true)).toBe(1);
  });
});

describe("finance", () => {
  it("inflates and grows SIPs like standard calculators", () => {
    expect(Math.round(inflate(100000, 6, 10))).toBe(179085);
    // ₹10,000/month, 12%, 10 years ≈ ₹23.2 L (start-of-month convention)
    expect(Math.round(sipFutureValue(10000, 12, 120) / 1000)).toBe(2323);
  });

  it("required SIP reaches the target", () => {
    const sip = requiredMonthlySip(2500000, 200000, 12, 120);
    expect(sip).toBeGreaterThan(0);
    const reached = sipFutureValue(sip, 12, 120) + 200000 * Math.pow(1.01, 120);
    expect(Math.round(reached)).toBe(2500000);
    expect(requiredMonthlySip(100, 1000, 10, 12)).toBe(0);
  });

  it("counts months to a date", () => {
    expect(monthsUntil("2026-12-09", "2027-12-09")).toBe(12);
    expect(monthsUntil("2026-12-09", "2027-12-01")).toBe(11);
    expect(monthsUntil("2026-12-09", "2020-01-01")).toBe(0);
  });

  it("goal health", () => {
    const base = { target: 1000, achieved: false, createdIso: "2026-01-01T00:00:00Z", todayIso: "2026-07-02", targetIso: "2027-01-01" };
    expect(goalHealth({ ...base, saved: 500 })).toBe("on_track");
    expect(goalHealth({ ...base, saved: 350 })).toBe("needs_attention");
    expect(goalHealth({ ...base, saved: 100 })).toBe("off_track");
    expect(goalHealth({ ...base, saved: 1000 })).toBe("done");
    expect(goalHealth({ ...base, saved: 0, targetIso: null })).toBe("no_date");
    expect(goalHealth({ ...base, saved: 0, todayIso: "2026-01-15" })).toBe("just_started");
  });

  it("retirement corpus is positive and grows with expenses", () => {
    const a = retirementPlan({ currentAge: 35, retireAge: 55, lifeExpectancy: 85, monthlyExpenseToday: 50000, inflationPct: 6, returnBeforePct: 11, returnAfterPct: 7, savedSoFar: 0 });
    const b = retirementPlan({ currentAge: 35, retireAge: 55, lifeExpectancy: 85, monthlyExpenseToday: 100000, inflationPct: 6, returnBeforePct: 11, returnAfterPct: 7, savedSoFar: 0 });
    expect(a.corpusNeeded).toBeGreaterThan(1e7);
    expect(Math.round(b.corpusNeeded / a.corpusNeeded)).toBe(2);
    expect(Math.round(a.monthlyExpenseAtRetirement)).toBe(160357);
    expect(a.monthlySipNeeded).toBeGreaterThan(0);
  });

  it("formats rupees the Indian way", () => {
    expect(shortRupees(2500000)).toBe("₹25 L");
    expect(shortRupees(32500000)).toBe("₹3.25 Cr");
    expect(shortRupees(45000)).toBe("₹45,000");
  });
});
