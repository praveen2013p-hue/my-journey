import { execFileSync } from "child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { decryptBackupBytes, encryptBackupBytes } from "./crypto";

const OLD = process.env.VAULT_ENC_KEY;
beforeEach(() => {
  process.env.VAULT_ENC_KEY = "test-vault-key-abcdefghijklmnopqrstuvwxyz";
});
afterEach(() => {
  process.env.VAULT_ENC_KEY = OLD;
});

describe("backup encryption", () => {
  it("round-trips and refuses the wrong key", async () => {
    const data = new TextEncoder().encode(JSON.stringify({ hello: "world", n: [1, 2, 3] }));
    const file = await encryptBackupBytes(data);
    expect(file.subarray(0, 4).toString()).toBe("MJB1");
    expect((await decryptBackupBytes(file)).toString()).toBe('{"hello":"world","n":[1,2,3]}');
    process.env.VAULT_ENC_KEY = "a-different-key-entirely-123456789";
    await expect(decryptBackupBytes(file)).rejects.toThrow();
  });

  it("the stand-alone decrypt script opens a file the app wrote", async () => {
    const snapshot = { format: "my-journey-backup", version: 1, createdAt: "2026-12-11T00:00:00Z", counts: { a: 2 }, tables: { a: [1, 2] } };
    const dir = mkdtempSync(path.join(os.tmpdir(), "mjb-"));
    const file = path.join(dir, "b.mjb");
    writeFileSync(file, await encryptBackupBytes(new TextEncoder().encode(JSON.stringify(snapshot))));
    const out = execFileSync("node", [path.join(__dirname, "../../scripts/decrypt-backup.mjs"), file], {
      env: { ...process.env },
    }).toString();
    expect(out).toContain("2 rows in 1 tables");
    expect(JSON.parse(readFileSync(path.join(dir, "b.json"), "utf8"))).toEqual(snapshot);
  });
});
