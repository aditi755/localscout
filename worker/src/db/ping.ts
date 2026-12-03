import { sql } from "./sql.ts";
const [r] = await sql`select version() as v, current_database() as db, pg_size_pretty(pg_database_size(current_database())) as size`;
console.log(r);
const ext = await sql`select name, installed_version from pg_available_extensions where name in ('postgis','pg_trgm')`;
console.log(ext);
await sql.end();
