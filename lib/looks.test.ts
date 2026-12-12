import { describe, expect, it } from "vitest";
import { LOOKS, LOOK_IDS, isLook, lookInfo, resolveLook } from "./looks";

describe("full-site looks", () => {
  it("falls back to the classic look of the saved dark/light mode", () => {
    expect(resolveLook(undefined, "light")).toBe("classic-light");
    expect(resolveLook("nope", "dark")).toBe("classic-dark");
    expect(resolveLook("forest", "light")).toBe("forest");
  });
  it("every look has info and a partner of the other mode", () => {
    for (const id of LOOK_IDS) {
      const info = lookInfo(id);
      expect(info.id).toBe(id);
      expect(isLook(info.partner)).toBe(true);
      expect(lookInfo(info.partner).mode).not.toBe(info.mode);
    }
    expect(LOOKS).toHaveLength(LOOK_IDS.length);
  });
});
