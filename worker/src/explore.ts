// Data-quality exploration for one city. Usage: npm run explore -- pune
// Streams Overture places in memory and prints a report. Writes nothing to disk.
import { getCity } from "./config/cities.ts";
import { sql } from "./db/sql.ts";
import { latestRelease, placeFilesFor } from "./overture/release.ts";
import { streamPlaces, type Stats } from "./overture/stream-places.ts";

const slug = process.argv[2] ?? "pune";
const city = await getCity(slug);

const t0 = Date.now();
const release = await latestRelease();
const files = await placeFilesFor(release, city.bbox);
console.log(`Release ${release} | ${city.name} | files: ${files.map((f) => f.id).join(", ")}`);

const stats: Stats = { bytesFetched: 0, rowGroupsRead: 0, rowGroupsTotal: 0 };
const count = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
const byBasic = new Map<string, number>(), byPrimary = new Map<string, number>(), byStatus = new Map<string, number>(), bySource = new Map<string, number>();
const conf = [0, 0, 0, 0, 0];
let total = 0, withPhone = 0, withWeb = 0, withAddr = 0, withName = 0;
const samples = new Map<string, string[]>();

for (const f of files) {
  for await (const p of streamPlaces(f.url, city.bbox, stats)) {
    total++;
    const basic = p.basic_category ?? "(none)";
    count(byBasic, basic);
    count(byPrimary, p.taxonomy?.primary ?? "(none)");
    count(byStatus, p.operating_status ?? "(none)");
    for (const s of p.sources ?? []) count(bySource, s.dataset ?? "?");
    conf[Math.min(4, Math.floor((p.confidence ?? 0) * 5))]++;
    if (p.phones?.length) withPhone++;
    if (p.websites?.length) withWeb++;
    if (p.addresses?.length && p.addresses[0]?.freeform) withAddr++;
    if (p.names?.primary) withName++;
    const s = samples.get(basic) ?? [];
    if (s.length < 4 && p.names?.primary) { s.push(`${p.names.primary} [${p.taxonomy?.primary}] ${p.addresses?.[0]?.freeform ?? ""}`.trim()); samples.set(basic, s); }
  }
  console.log(`  ${f.id}: read ${stats.rowGroupsRead} row groups so far, ${(stats.bytesFetched / 1e6).toFixed(1)} MB fetched`);
}

const pct = (n: number) => `${((100 * n) / Math.max(1, total)).toFixed(1)}%`;
const top = (m: Map<string, number>, n: number) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n);

console.log(`\n=== ${city.name}: ${total.toLocaleString()} places ===`);
console.log(`Network: ${(stats.bytesFetched / 1e6).toFixed(1)} MB fetched, ${stats.rowGroupsRead}/${stats.rowGroupsTotal} row groups, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
console.log(`Has name ${pct(withName)} | phone ${pct(withPhone)} | website ${pct(withWeb)} | address ${pct(withAddr)}`);
console.log(`Confidence 0-.2:${conf[0]} .2-.4:${conf[1]} .4-.6:${conf[2]} .6-.8:${conf[3]} .8-1:${conf[4]}`);
console.log(`Operating status:`, Object.fromEntries(byStatus));
console.log(`Sources:`, Object.fromEntries(bySource));
console.log(`\nTop basic_category (${byBasic.size} distinct):`);
for (const [k, v] of top(byBasic, 70)) console.log(`  ${String(v).padStart(6)}  ${k}`);
console.log(`\nTop taxonomy.primary (${byPrimary.size} distinct):`);
for (const [k, v] of top(byPrimary, 40)) console.log(`  ${String(v).padStart(6)}  ${k}`);
console.log(`\nSamples:`);
for (const [k] of top(byBasic, 25)) console.log(`  ${k}:\n    ${(samples.get(k) ?? []).join("\n    ")}`);
await sql.end();
