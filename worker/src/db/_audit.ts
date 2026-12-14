import { sql } from "./sql.ts";
// Source categories reaching a place type only through a parent (not listed in source_category_map).
const rows = await sql`
  with m as (select replace(source_category,'=','') c from source_category_map where source_name='overture')
  select coalesce(b.source_place_type,b.place_type) spt, b.raw_categories[1] cat, count(*)::int n,
         (array_agg(b.name order by random()))[1:3] eg
  from businesses b
  where b.raw_categories[1] is not null and b.raw_categories[1] not in (select c from m)
  group by 1,2 having count(*) >= 15 order by 1, 3 desc`;
for (const r of rows) console.log(`${r.spt.padEnd(18)} ${String(r.n).padStart(5)}  ${r.cat.padEnd(40)} ${r.eg.join(" | ")}`);
await sql.end();
