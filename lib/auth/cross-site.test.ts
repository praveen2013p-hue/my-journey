import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { isCrossSiteWrite } from "./cross-site";

function req(path: string, method: string, headers: Record<string, string> = {}) {
  return new NextRequest(new URL(path, "https://journey.example.com"), { method, headers });
}

describe("isCrossSiteWrite", () => {
  it("allows same-site writes and all reads", () => {
    expect(isCrossSiteWrite(req("/api/trades", "POST", { origin: "https://journey.example.com" }))).toBe(false);
    expect(isCrossSiteWrite(req("/api/trades", "GET", { origin: "https://evil.example" }))).toBe(false);
    expect(isCrossSiteWrite(req("/api/trades", "POST"))).toBe(false);
  });

  it("blocks writes from another site", () => {
    expect(isCrossSiteWrite(req("/api/trades", "POST", { origin: "https://evil.example" }))).toBe(true);
    expect(isCrossSiteWrite(req("/api/vault/items/1", "DELETE", { "sec-fetch-site": "cross-site" }))).toBe(true);
    expect(isCrossSiteWrite(req("/api/auth/login", "POST", { origin: "null" }))).toBe(true);
  });

  it("never blocks the TradingView webhook", () => {
    expect(isCrossSiteWrite(req("/api/webhooks/tradingview", "POST", { origin: "https://tradingview.com", "sec-fetch-site": "cross-site" }))).toBe(false);
  });
});
