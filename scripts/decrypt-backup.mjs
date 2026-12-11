#!/usr/bin/env node
/**
 * Opens a nightly backup file (.mjb) and writes the readable JSON next to it.
 *
 *   VAULT_ENC_KEY=... node scripts/decrypt-backup.mjs my-journey-backup-2026-12-11.mjb
 *
 * Same format as lib/backup/crypto.ts: "MJB1" | iv(12) | AES-256-GCM(gzip(json)),
 * key = SHA-256("mj-backup-v1:" + VAULT_ENC_KEY). Reads only; changes nothing.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { webcrypto as crypto } from "node:crypto";
import { gunzipSync } from "node:zlib";

const file = process.argv[2];
const secret = process.env.VAULT_ENC_KEY;
if (!file || !secret) {
  console.error("Usage: VAULT_ENC_KEY=... node scripts/decrypt-backup.mjs <file.mjb>");
  process.exit(1);
}
const buf = readFileSync(file);
if (buf.subarray(0, 4).toString() !== "MJB1") {
  console.error("Not a My Journey backup file.");
  process.exit(1);
}
const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`mj-backup-v1:${secret}`));
const key = await crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["decrypt"]);
const plain = Buffer.from(await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.subarray(4, 16) }, key, buf.subarray(16)));
const bytes = gunzipSync(plain);
let snap = null;
try {
  snap = JSON.parse(bytes.toString("utf8"));
} catch {
  // A vault document file (PDF, image...), not a database backup.
}
const base = file.replace(/\.mjb$/, "");
const out = snap ? `${base.replace(/\.json$/, "")}.json` : base === file ? `${file}.out` : base;
writeFileSync(out, bytes);
if (snap?.format === "my-journey-backup") {
  const rows = Object.values(snap.counts).reduce((a, b) => a + b, 0);
  console.log(`Backup from ${snap.createdAt}: ${rows} rows in ${Object.keys(snap.counts).length} tables -> ${out}`);
} else {
  console.log(`Decrypted file -> ${out}`);
}
