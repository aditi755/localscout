// Fill businesses.brand_name / brand_wikidata from Overture without a full re-import.
// Usage: npm run backfill-brands -- bengaluru
// Streams the city's places, keeps only branded records (~5%) and updates those rows in place,
// so database growth is tiny (a full re-import temporarily doubles the city's storage).
import { getCity } from "./config/cities.ts";
import { sql } from "./db/sql.ts";
import { cleanText } from "./normalize.ts";
import { latestRelease, placeFilesFor } from "./overture/release.ts";
import { streamPlaces, type Stats } from "./overture/stream-places.ts";

const slug = process.argv[2];
if (!slug) throw new Error("Usage: npm run backfill-brands -- <city-slug>");
const city = await getCity(slug);
const release = await latestRelease();
const stats: Stats = { bytesFetched: 0, rowGroupsRead: 0, rowGroupsTotal: 0 };

const ids: string[] = [], names: string[] = [], wds: (string | null)[] = [];
for (const f of await placeFilesFor(release, city.bbox)) {
  for await (const p of streamPlaces(f.url, city.bbox, stats, ["id", "brand", "bbox"])) {
    const name = cleanText(p.brand?.names?.primary);
    if (!name) continue;
    ids.push(p.id); names.push(name); wds.push(p.brand?.wikidata ?? null);
  }
}
console.log(`${city.name}: ${ids.length.toLocaleString()} branded places in source (${(stats.bytesFetched / 1e6).toFixed(1)} MB streamed)`);

let updated = 0;
for (let i = 0; i < ids.length; i += 5000) {
  const res = await sql`
    update businesses b set brand_name = u.name, brand_wikidata = u.wd
    from unnest(${ids.slice(i, i + 5000)}::text[], ${names.slice(i, i + 5000)}::text[], ${wds.slice(i, i + 5000)}::text[]) as u(sid, name, wd)
    join source_records s on s.source_name = 'overture' and s.source_record_id = u.sid
    where b.id = s.business_id and b.city_id = ${city.id}
      and (b.brand_name is distinct from u.name or b.brand_wikidata is distinct from u.wd)`;
  updated += res.count;
}
console.log(`${city.name}: ${updated.toLocaleString()} businesses updated`);
await sql.end();
