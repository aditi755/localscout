import { sql } from "./sql.ts";
console.table(await sql`
  select c.relname as table, pg_size_pretty(pg_total_relation_size(c.oid)) as total,
         pg_size_pretty(pg_relation_size(c.oid)) as data,
         pg_size_pretty(pg_indexes_size(c.oid)) as indexes
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' order by pg_total_relation_size(c.oid) desc limit 6`);
await sql.end();
