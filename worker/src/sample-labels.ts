// Draw a reproducible random sample of businesses to label by hand for the category accuracy check.
// Usage: npm run sample-labels -- pune [perCategory=20]   -> writes worker/eval/labels-<city>.json
// Stratified: N businesses whose SOURCE type is a direct competitor in each of the 9 categories.
// Labelling: set "truth" to the correct place_type slug, or "unclassified" (fits none of our types),
// or "unsure" (skipped by the evaluator). Never fill it in from the classifier's output.
import fs from "node:fs";
import path from "node:path";
import { getCity } from "./config/cities.ts";
import { sql } from "./db/sql.ts";
import { PROJECT_ROOT } from "./env.ts";

const slug = process.argv[2];
const per = Number(process.argv[3] ?? 20);
if (!slug) throw new Error("Usage: npm run sample-labels -- <city-slug> [perCategory]");
const city = await getCity(slug);
const out = path.join(PROJECT_ROOT, "worker", "eval", `labels-${slug}.json`);
if (fs.existsSync(out)) throw new Error(`${out} exists; delete it first (it may hold your labels)`);

const rows = await sql`
  with src as (
    select b.*, coalesce(b.source_place_type, b.place_type) spt from businesses b where b.city_id = ${city.id}
  ), picked as (
    select bc.slug category, s.id, s.name, s.raw_categories[1] source_category, s.locality, s.spt,
           row_number() over (partition by bc.slug order by md5(s.id::text || 'localscout-eval-1')) rn
    from src s
    join category_relationships cr on cr.related_place_type = s.spt and cr.relationship_type = 'direct'
    join business_categories bc on bc.id = cr.business_category_id
  )
  select p.category, p.name, p.source_category, p.locality, p.spt source_place_type,
         (select sr.source_record_id from source_records sr where sr.business_id = p.id and sr.source_name = 'overture' limit 1) source_record_id
  from picked p where p.rn <= ${per} order by p.category, p.rn`;

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(rows.map((r) => ({ ...r, truth: null })), null, 1) + "\n");
console.log(`Wrote ${rows.length} rows to ${out}`);
await sql.end();
