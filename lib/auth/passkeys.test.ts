import { describe, expect, it } from "vitest";
import { relyingParty } from "./passkeys";
import { createPasskeyChallengeCookieValue, verifyPasskeyChallengeCookieValue, createMfaPendingCookieValue } from "./session";

describe("relyingParty", () => {
  it("uses the request host and https on Vercel", () => {
    const r = new Request("https://x.test/api", { headers: { "x-forwarded-host": "my.example.com", "x-forwarded-proto": "https" } });
    expect(relyingParty(r)).toEqual({ rpID: "my.example.com", origin: "https://my.example.com" });
  });
  it("keeps the port in the origin but not the rpID (localhost)", () => {
    const r = new Request("http://localhost:3000/api", { headers: { host: "localhost:3000" } });
    expect(relyingParty(r)).toEqual({ rpID: "localhost", origin: "http://localhost:3000" });
  });
});

describe("passkey challenge cookie", () => {
  it("round-trips for the right kind only", async () => {
    const v = await createPasskeyChallengeCookieValue("login", "a@b.c", "chal");
    expect(await verifyPasskeyChallengeCookieValue(v, "login")).toEqual({ email: "a@b.c", challenge: "chal" });
    expect(await verifyPasskeyChallengeCookieValue(v, "register")).toBeNull();
  });
  it("rejects tampering and other cookie kinds", async () => {
    const v = await createPasskeyChallengeCookieValue("login", "a@b.c", "chal");
    expect(await verifyPasskeyChallengeCookieValue(v.slice(0, -2) + "xx", "login")).toBeNull();
    expect(await verifyPasskeyChallengeCookieValue(await createMfaPendingCookieValue("a@b.c"), "login")).toBeNull();
  });
});
