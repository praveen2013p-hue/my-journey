#!/usr/bin/env node
/**
 * Puts rows from a backup back into Supabase. SAFE BY DEFAULT:
 *  - without --yes it only prints what it WOULD do (dry run);
 *  - it upserts by primary key (adds missing rows, overwrites rows with the
 *    same id) and NEVER deletes anything;
 *  - --table limits it to the tables you name.
 *
 *   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *     node scripts/restore-backup.mjs backup.json --table vault_items --table vault_contacts [--yes]
 *
 * backup.json = a decrypted nightly file (scripts/decrypt-backup.mjs) or a
 * Settings "Download everything" export. Take a fresh export first.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--table");
const tables = args.flatMap((a, i) => (a === "--table" ? [args[i + 1]] : []));
const apply = args.includes("--yes");
if (!file) {
  console.error("Usage: node scripts/restore-backup.mjs <backup.json> [--table name ...] [--yes]");
  process.exit(1);
}
const snap = JSON.parse(readFileSync(file, "utf8"));
if (snap.format !== "my-journey-backup") throw new Error("Not a My Journey backup JSON.");

// Primary keys that aren't "id".
const CONFLICT = {
  auth_mfa: "email",
  allowed_users: "email",
  user_settings: "user_id",
  alert_reviews: "user_id,alert_id",
  pf_interest_rates: "user_id,fy_start",
  stock_notes: "user_id,market,ticker",
  watchlist_items: "user_id,market,ticker",
  weekly_reflections: "user_id,week_ending",
};
const chosen = tables.length ? tables : Object.keys(snap.tables);
const supabase = apply
  ? createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  : null;

console.log(`${apply ? "RESTORING" : "DRY RUN (add --yes to write)"} from backup of ${snap.createdAt}`);
for (const table of chosen) {
  const rows = snap.tables[table];
  if (!rows) {
    console.log(`  ${table}: not in this backup, skipped`);
    continue;
  }
  console.log(`  ${table}: ${rows.length} rows`);
  if (!apply || rows.length === 0) continue;
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await supabase.from(table).upsert(rows.slice(i, i + 500), { onConflict: CONFLICT[table] ?? "id" });
    if (error) {
      console.error(`    failed: ${error.message}`);
      process.exitCode = 1;
      break;
    }
  }
}
