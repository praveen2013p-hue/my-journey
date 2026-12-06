import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isLoginConfigured, verifyLoginCredentials } from "./login-credentials";

const ORIGINAL_USERS = process.env.LOGIN_USERS;
const ORIGINAL_EMAILS = process.env.ALLOWED_EMAILS;

afterEach(() => {
  if (ORIGINAL_USERS === undefined) delete process.env.LOGIN_USERS;
  else process.env.LOGIN_USERS = ORIGINAL_USERS;
  if (ORIGINAL_EMAILS === undefined) delete process.env.ALLOWED_EMAILS;
  else process.env.ALLOWED_EMAILS = ORIGINAL_EMAILS;
});

describe("isLoginConfigured", () => {
  it("is false when LOGIN_USERS is unset", () => {
    delete process.env.LOGIN_USERS;
    expect(isLoginConfigured()).toBe(false);
  });

  it("is true once LOGIN_USERS and ALLOWED_EMAILS line up", () => {
    process.env.ALLOWED_EMAILS = "praveen@example.com";
    process.env.LOGIN_USERS = "praveen.kumar:secret";
    expect(isLoginConfigured()).toBe(true);
  });

  it("is false when a username:password pair has no matching email (index out of range)", () => {
    process.env.ALLOWED_EMAILS = "";
    process.env.LOGIN_USERS = "praveen.kumar:secret";
    expect(isLoginConfigured()).toBe(false);
  });
});

describe("verifyLoginCredentials", () => {
  beforeEach(() => {
    process.env.ALLOWED_EMAILS = "praveen@example.com,purnima@example.com";
    process.env.LOGIN_USERS = "praveen.kumar:test-pass-1,purnima.anand:test-pass-2";
  });

  it("resolves the first pair to the first (owner) email", async () => {
    expect(await verifyLoginCredentials("praveen.kumar", "test-pass-1")).toBe("praveen@example.com");
  });

  it("resolves the second pair to the second email", async () => {
    expect(await verifyLoginCredentials("purnima.anand", "test-pass-2")).toBe("purnima@example.com");
  });

  it("is case-insensitive on username", async () => {
    expect(await verifyLoginCredentials("Praveen.Kumar", "test-pass-1")).toBe("praveen@example.com");
  });

  it("rejects a wrong password", async () => {
    expect(await verifyLoginCredentials("praveen.kumar", "wrong")).toBeNull();
  });

  it("rejects an unknown username", async () => {
    expect(await verifyLoginCredentials("nobody", "test-pass-1")).toBeNull();
  });

  it("handles a password containing a colon", async () => {
    process.env.LOGIN_USERS = "praveen.kumar:pass:word";
    expect(await verifyLoginCredentials("praveen.kumar", "pass:word")).toBe("praveen@example.com");
  });
});
