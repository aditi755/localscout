// Re-check every business's category with classify.ts and apply manual overrides.
// Usage: npm run reclassify -- pune          (writes)
//        npm run reclassify -- pune --dry    (prints what would change, writes nothing)
// Idempotent: always starts from source_place_type (the type the source gave), never from a previous result.
// Afterwards re-run `npm run baselines -- <city>` and `npm run areas -- <city>` so precomputed numbers match.
import { classify, type ClassifyResult } from "./classify.ts";
import { getCity } from "./config/cities.ts";
import { refreshCityCoverage } from "./db/coverage.ts";
import { sql } from "./db/sql.ts";

const slug = process.argv[2];
const dry = process.argv.includes("--dry");
if (!slug) throw new Error("Usage: npm run reclassify -- <city-slug> [--dry]");
const city = await getCity(slug);

const mapRows = await sql<{ source_category: string }[]>`select source_category from source_category_map where source_name = 'overture'`;
const direct = new Set(mapRows.map((r) => r.source_category.replace(/^=/, "")));
const overrides = new Map(
  (await sql<{ source_record_id: string; place_type: string; note: string | null }[]>`
    select source_record_id, place_type, note from category_overrides where source_name = 'overture'`).map((r) => [r.source_record_id, r] as const),
);

const rows = await sql<{ id: string; name: string; place_type: string; source_place_type: string | null; primary_cat: string | null; source_ids: string[] }[]>`
  select b.id, b.name, b.place_type, b.source_place_type, b.raw_categories[1] primary_cat,
         coalesce(array_agg(s.source_record_id) filter (where s.source_name = 'overture'), '{}') source_ids
  from businesses b left join source_records s on s.business_id = b.id
  where b.city_id = ${city.id}
  group by b.id`;
console.log(`${city.name}: ${rows.length.toLocaleString()} businesses, ${overrides.size} overrides`);

type Out = { id: string; pt: string; spt: string; conf: number; method: string; reason: string };
const out: Out[] = [];
const transitions = new Map<string, { n: number; examples: string[] }>();
const methods = new Map<string, number>();

for (const r of rows) {
  const src = r.source_place_type ?? r.place_type;
  const ov = r.source_ids.map((id) => overrides.get(id)).find(Boolean);
  const res: ClassifyResult = ov
    ? { placeType: ov.place_type, confidence: 1, method: "override", reason: ov.note ?? "manual correction" }
    : classify({ name: r.name, sourcePlaceType: src, sourceCategory: r.primary_cat, sourceMatchedDirectly: !!r.primary_cat && direct.has(r.primary_cat) });
  out.push({ id: r.id, pt: res.placeType, spt: src, conf: res.confidence, method: res.method, reason: res.reason });
  methods.set(res.method, (methods.get(res.method) ?? 0) + 1);
  if (res.placeType !== src) {
    const k = `${src} -> ${res.placeType}`;
    const t = transitions.get(k) ?? { n: 0, examples: [] };
    t.n++;
    if (t.examples.length < 4) t.examples.push(r.name);
    transitions.set(k, t);
  }
}

const changed = out.filter((o) => o.pt !== o.spt).length;
console.log(`\nChanged from source: ${changed.toLocaleString()} (${((100 * changed) / out.length).toFixed(1)}%)`);
console.log("By method:", Object.fromEntries([...methods].sort((a, b) => b[1] - a[1])));
console.log("\nTop changes:");
for (const [k, v] of [...transitions].sort((a, b) => b[1].n - a[1].n).slice(0, 40))
  console.log(`  ${String(v.n).padStart(5)}  ${k.padEnd(40)} e.g. ${v.examples.join(" | ")}`);

if (dry) {
  console.log("\n--dry: nothing written");
  await sql.end();
  process.exit(0);
}

const [{ release } = { release: null }] = await sql<{ release: string | null }[]>`
  select dataset_release release from dataset_imports where city_id = ${city.id} and status = 'completed' order by finished_at desc limit 1`;
const BATCH = 5000;
await sql.begin(async (tx) => {
  for (let i = 0; i < out.length; i += BATCH) {
    const chunk = out.slice(i, i + BATCH);
    await tx`
      update businesses b set place_type = v.pt, source_place_type = v.spt, category_confidence = v.conf,
             category_method = v.method, category_reason = v.reason, updated_at = now()
      from jsonb_to_recordset(${tx.json(chunk)}::jsonb) as v(id uuid, pt text, spt text, conf real, method text, reason text)
      where b.id = v.id`;
    process.stdout.write(`\r  updated ${Math.min(i + BATCH, out.length).toLocaleString()} / ${out.length.toLocaleString()}`);
  }
  console.log();
  await refreshCityCoverage(tx, city.id, release);
});
console.log(`Done. Now run: npm run baselines -- ${slug}  and  npm run areas -- ${slug}`);
await sql.end();
