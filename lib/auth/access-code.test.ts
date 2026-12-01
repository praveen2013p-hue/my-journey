import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isAccessCodeConfigured, isAccessCodeValid } from "./access-code";

const ORIGINAL_CODE = process.env.LOGIN_ACCESS_CODE;

afterEach(() => {
  if (ORIGINAL_CODE === undefined) delete process.env.LOGIN_ACCESS_CODE;
  else process.env.LOGIN_ACCESS_CODE = ORIGINAL_CODE;
});

describe("isAccessCodeConfigured", () => {
  it("is false when LOGIN_ACCESS_CODE is unset", () => {
    delete process.env.LOGIN_ACCESS_CODE;
    expect(isAccessCodeConfigured()).toBe(false);
  });

  it("is true once LOGIN_ACCESS_CODE is set", () => {
    process.env.LOGIN_ACCESS_CODE = "sesame";
    expect(isAccessCodeConfigured()).toBe(true);
  });
});

describe("isAccessCodeValid", () => {
  beforeEach(() => {
    process.env.LOGIN_ACCESS_CODE = "sesame";
  });

  it("accepts the exact configured code", async () => {
    expect(await isAccessCodeValid("sesame")).toBe(true);
  });

  it("rejects a wrong code", async () => {
    expect(await isAccessCodeValid("wrong")).toBe(false);
  });

  it("rejects an empty code", async () => {
    expect(await isAccessCodeValid("")).toBe(false);
  });

  it("never locks anyone out when no code is configured", async () => {
    delete process.env.LOGIN_ACCESS_CODE;
    expect(await isAccessCodeValid("anything")).toBe(true);
    expect(await isAccessCodeValid("")).toBe(true);
  });
});
