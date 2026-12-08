import { beforeEach, describe, expect, it } from "vitest";
import { createAlertRule, deleteAlertRule, listAlertRules, updateAlertRule } from "./alert-rules";
import { __resetStoreForTests } from "./local-store";

const BASE_INPUT = {
  name: "High quality IN breakouts",
  market: "IN" as const,
  signal_type: "breakout" as const,
  grades: ["A" as const],
  sector: null,
  industry: null,
  min_quality_score: 75,
  min_vol_ratio: null,
  min_mrs: null,
  min_rs_rating: null,
  enabled: true,
};

beforeEach(async () => {
  await __resetStoreForTests();
});

describe("alert rules", () => {
  it("creates and lists a user's own rules, oldest first", async () => {
    await createAlertRule("u1", { ...BASE_INPUT, name: "First" });
    await createAlertRule("u1", { ...BASE_INPUT, name: "Second" });
    await createAlertRule("u2", { ...BASE_INPUT, name: "Someone else's" });

    const rules = await listAlertRules("u1");
    expect(rules.map((r) => r.name)).toEqual(["First", "Second"]);
  });

  it("updateAlertRule patches only the given fields and only for the owning user", async () => {
    const rule = await createAlertRule("u1", BASE_INPUT);
    await updateAlertRule("u1", rule.id, { enabled: false });
    await updateAlertRule("u2", rule.id, { name: "Hijacked" }); // wrong user, must no-op

    const [reloaded] = await listAlertRules("u1");
    expect(reloaded.enabled).toBe(false);
    expect(reloaded.name).toBe("High quality IN breakouts");
  });

  it("deleteAlertRule only removes the owning user's rule", async () => {
    const rule = await createAlertRule("u1", BASE_INPUT);
    await deleteAlertRule("u2", rule.id); // wrong user, must no-op
    expect(await listAlertRules("u1")).toHaveLength(1);

    await deleteAlertRule("u1", rule.id);
    expect(await listAlertRules("u1")).toHaveLength(0);
  });
});
