import { describe, expect, it } from "vitest";
import { alertPushMessage } from "./alert-message";

describe("alertPushMessage", () => {
  it("names the stock and signal for stage2", () => {
    expect(alertPushMessage({ type: "stage2", ticker: "SBIN", signal: "Breakout" })?.title).toBe("SBIN: Breakout");
  });
  it("uses the text of a plain-text alert", () => {
    expect(alertPushMessage({ type: "text", message: "SBIN crossed 800" })?.body).toBe("SBIN crossed 800");
  });
  it("stays quiet for sector boards and empty text", () => {
    expect(alertPushMessage({ type: "sectorBoard" })).toBeNull();
    expect(alertPushMessage({ type: "text", message: "  " })).toBeNull();
  });
});
