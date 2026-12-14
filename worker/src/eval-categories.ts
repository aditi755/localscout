// Category accuracy against hand labels.  Usage: npm run eval-categories -- pune
// Reads worker/eval/labels-<city>.json (see sample-labels.ts) and compares, for every labelled business:
//   before = the type its source category mapped to
//   after  = classify.ts (+ manual overrides), run live, so this works before or after `reclassify`
// Two types count as the same answer when the app treats them identically, i.e. they have exactly the
// same relationships in every category (e.g. cafe vs restaurant). 'unsure' labels are skipped.
import fs from "node:fs";
import path from "node:path";
import { classify } from "./classify.ts";
import { sql } from "./db/sql.ts";
import { PROJECT_ROOT } from "./env.ts";

const slug = process.argv[2];
if (!slug) throw new Error("Usage: npm run eval-categories -- <city-slug>");
type Label = { category: string; name: string; source_category: string | null; source_place_type: string; source_record_id: string | null; truth: string | null };
const labels: Label[] = JSON.parse(fs.readFileSync(path.join(PROJECT_ROOT, "worker", "eval", `labels-${slug}.json`), "utf8"));

const direct = new Set((await sql`select source_category from source_category_map where source_name = 'overture'`).map((r) => String(r.source_category).replace(/^=/, "")));
const overrides = new Map((await sql`select source_record_id, place_type from category_overrides where source_name = 'overture'`).map((r) => [r.source_record_id, r.place_type] as const));
const rels = await sql<{ slug: string; place_type: string; rel: string }[]>`
  select bc.slug, cr.related_place_type place_type, cr.relationship_type rel
  from category_relationships cr join business_categories bc on bc.id = cr.business_category_id`;
await sql.end();

// "Role signature" of a place type: how every category sees it.
const sig = new Map<string, string[]>();
for (const r of rels) (sig.get(r.place_type) ?? sig.set(r.place_type, []).get(r.place_type)!).push(`${r.slug}:${r.rel}`);
const role = (t: string) => (sig.get(t) ?? []).sort().join(",") || "none";
const same = (a: string, b: string) => a === b || role(a) === role(b);
const directFor = (cat: string, t: string) => rels.some((r) => r.slug === cat && r.place_type === t && r.rel === "direct");

const rows = labels.filter((l) => l.truth && l.truth !== "unsure").map((l) => {
  const after = (l.source_record_id && overrides.get(l.source_record_id)) ||
    classify({ name: l.name, sourcePlaceType: l.source_place_type, sourceCategory: l.source_category,
               sourceMatchedDirectly: !!l.source_category && direct.has(l.source_category) }).placeType;
  return { ...l, truth: l.truth!, before: l.source_place_type, after };
});

const pct = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1)}%` : "-");
const okB = rows.filter((r) => same(r.before, r.truth)).length;
const okA = rows.filter((r) => same(r.after, r.truth)).length;
console.log(`${slug}: ${rows.length} labelled businesses (${labels.length - rows.length} unsure/unlabelled skipped)\n`);
console.log(`Correct type        before ${pct(okB, rows.length).padStart(6)}   after ${pct(okA, rows.length).padStart(6)}`);

// What a user sees: of the businesses listed as direct competitors for category X, how many really are?
let listedB = 0, trueB = 0, listedA = 0, trueA = 0, missedA = 0, realDirect = 0;
for (const r of rows) {
  const truthDirect = directFor(r.category, r.truth);
  if (truthDirect) realDirect++;
  if (directFor(r.category, r.before)) { listedB++; if (truthDirect) trueB++; }
  if (directFor(r.category, r.after)) { listedA++; if (truthDirect) trueA++; } else if (truthDirect) missedA++;
}
console.log(`Competitor lists    before ${pct(trueB, listedB).padStart(6)}   after ${pct(trueA, listedA).padStart(6)}   (share of listed competitors that really are one)`);
console.log(`Lost by the check   ${missedA} of ${realDirect} real competitors are no longer listed\n`);

console.log("By category            n   before    after");
for (const cat of [...new Set(rows.map((r) => r.category))]) {
  const g = rows.filter((r) => r.category === cat);
  console.log(`  ${cat.padEnd(20)} ${String(g.length).padStart(3)}   ${pct(g.filter((r) => same(r.before, r.truth)).length, g.length).padStart(6)}   ${pct(g.filter((r) => same(r.after, r.truth)).length, g.length).padStart(6)}`);
}

const wrong = rows.filter((r) => !same(r.after, r.truth));
if (wrong.length) {
  console.log("\nStill wrong after the check:");
  for (const r of wrong) console.log(`  ${r.name.slice(0, 50).padEnd(50)} source ${r.before.padEnd(16)} -> ${r.after.padEnd(16)} truth ${r.truth}`);
}
const fixed = rows.filter((r) => !same(r.before, r.truth) && same(r.after, r.truth));
const broken = rows.filter((r) => same(r.before, r.truth) && !same(r.after, r.truth));
console.log(`\nFixed by the check: ${fixed.length}   Broken by the check: ${broken.length}`);
