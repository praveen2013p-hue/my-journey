import { readdirSync, readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { BACKUP_TABLES, SKIPPED_TABLES } from "./tables";

describe("backup table list", () => {
  it("covers every table any migration creates", () => {
    const dir = path.join(__dirname, "../../supabase/migrations");
    const created = new Set<string>();
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql"))) {
      const sql = readFileSync(path.join(dir, file), "utf8").replace(/--.*$/gm, "");
      for (const m of sql.matchAll(/create table (?:if not exists )?(?:public\.)?([a-z_]+)/gi)) created.add(m[1]);
    }
    const covered = new Set<string>([...BACKUP_TABLES, ...Object.keys(SKIPPED_TABLES)]);
    const missing = [...created].filter((t) => !covered.has(t));
    expect(missing).toEqual([]);
  });
});
