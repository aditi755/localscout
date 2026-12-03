// Applies supabase/migrations/*.sql in order, once each (tracked in _migrations).
import fs from "node:fs";
import path from "node:path";
import { PROJECT_ROOT } from "../env.ts";
import { sql } from "./sql.ts";

const dir = path.join(PROJECT_ROOT, "supabase", "migrations");
await sql`create table if not exists _migrations (name text primary key, applied_at timestamptz not null default now())`;
const applied = new Set((await sql`select name from _migrations`).map((r) => r.name));

for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
  if (applied.has(file)) { console.log(`skip  ${file}`); continue; }
  const body = fs.readFileSync(path.join(dir, file), "utf8");
  await sql.begin(async (tx) => {
    await tx.unsafe(body);
    await tx`insert into _migrations (name) values (${file})`;
  });
  console.log(`apply ${file}`);
}
await sql.end();
