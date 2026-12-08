import { beforeEach, describe, expect, it } from "vitest";
import { listReviewedAlertIds, markAlertsReviewed, unmarkAlertsReviewed } from "./alert-reviews";
import { __resetStoreForTests } from "./local-store";

beforeEach(async () => {
  await __resetStoreForTests();
});

describe("alert reviews", () => {
  it("marks a batch of alerts reviewed and lists them back as a set", async () => {
    await markAlertsReviewed("u1", ["a1", "a2"]);
    const reviewed = await listReviewedAlertIds("u1");
    expect(reviewed.has("a1")).toBe(true);
    expect(reviewed.has("a2")).toBe(true);
    expect(reviewed.has("a3")).toBe(false);
  });

  it("is idempotent - re-marking an already-reviewed id in a mixed batch never duplicates", async () => {
    await markAlertsReviewed("u1", ["a1"]);
    await markAlertsReviewed("u1", ["a1", "a2"]);
    expect((await listReviewedAlertIds("u1")).size).toBe(2);
  });

  it("keeps review state separate per user", async () => {
    await markAlertsReviewed("u1", ["a1"]);
    expect((await listReviewedAlertIds("u2")).has("a1")).toBe(false);
  });

  it("unmarkAlertsReviewed removes only the given ids for that user", async () => {
    await markAlertsReviewed("u1", ["a1", "a2"]);
    await unmarkAlertsReviewed("u1", ["a1"]);
    const reviewed = await listReviewedAlertIds("u1");
    expect(reviewed.has("a1")).toBe(false);
    expect(reviewed.has("a2")).toBe(true);
  });
});
