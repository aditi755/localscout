// Spot-check deduplication: random businesses that were merged from several source records.
import { sql } from "./sql.ts";
console.table(await sql`
  select b.name, b.place_type, count(*)::int as sources,
         string_agg(distinct s.raw_data->>'taxonomy_primary', ', ') as source_categories
  from businesses b join source_records s on s.business_id = b.id
  group by b.id having count(*) > 1 order by random() limit 15`);
await sql.end();
