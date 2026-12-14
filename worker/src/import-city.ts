// Import one city from Overture into Supabase.  Usage: npm run import -- pune
// Streams from cloud storage -> maps categories (DB config) -> cleans -> dedups -> bulk inserts.
// Nothing is written to local disk.
import { randomUUID } from "node:crypto";
import { sql } from "./db/sql.ts";
import { latestRelease, placeFilesFor } from "./overture/release.ts";
import { streamPlaces, type Stats } from "./overture/stream-places.ts";
import { cleanText, metresBetween, normalizeName, normalizePhone, normalizeWebsite } from "./normalize.ts";
import { classify } from "./classify.ts";
import { refreshCityCoverage } from "./db/coverage.ts";

const MIN_CONFIDENCE = 0.2;
const DEDUP_RADIUS_M = 60;
const BATCH = 1000;
const SOURCE = "overture";
const LICENCE = { licence: "CDLA-Permissive-2.0", provider: "Overture Maps Foundation", url: "https://docs.overturemaps.org/attribution/" };

const slug = process.argv[2];
if (!slug) throw new Error("Usage: npm run import -- <city-slug>");

// ---- config from the database -------------------------------------------
const [city] = await sql`
  select id, name, is_enabled, st_xmin(bbox) xmin, st_ymin(bbox) ymin, st_xmax(bbox) xmax, st_ymax(bbox) ymax
  from cities where slug = ${slug}`;
if (!city) throw new Error(`City '${slug}' not found in cities table`);
if (!city.is_enabled) throw new Error(`City '${slug}' is disabled (cities.is_enabled = false)`);
const bbox = { xmin: city.xmin, ymin: city.ymin, xmax: city.xmax, ymax: city.ymax };

const mapRows = await sql`select source_category, place_type from source_category_map where source_name = ${SOURCE}`;
const primaryOnly = new Map<string, string>(), anyLevel = new Map<string, string>();
for (const r of mapRows) {
  if (r.source_category.startsWith("=")) primaryOnly.set(r.source_category.slice(1), r.place_type);
  else anyLevel.set(r.source_category, r.place_type);
}
const groupOf = new Map((await sql`select slug, "group" from place_types`).map((r) => [r.slug, r.group] as const));

const overrides = new Map((await sql`select source_record_id, place_type, note from category_overrides where source_name = ${SOURCE}`).map((r) => [r.source_record_id, r] as const));

function mapCategory(primary: string | null, hierarchy: string[]): string | null {
  if (primary) {
    const hit = anyLevel.get(primary) ?? primaryOnly.get(primary);
    if (hit) return hit;
  }
  for (let i = hierarchy.length - 1; i >= 0; i--) {
    const node = hierarchy[i];
    if (node === primary) continue;
    const hit = anyLevel.get(node);
    if (hit) return hit;
  }
  return null;
}

// ---- dedup rule ------------------------------------------------------------
// Same physical business = within DEDUP_RADIUS_M, same place-type group, AND one of:
//   identical normalized name | one name contains the other (>= 6 chars) | identical phone.
// Never merges on name similarity alone.
function isSameBusiness(a: Rec, b: Rec): boolean {
  if (groupOf.get(a.place_type) !== groupOf.get(b.place_type)) return false;
  if (metresBetween(a.lat, a.lng, b.lat, b.lng) > DEDUP_RADIUS_M) return false;
  const [x, y] = [a.normalized_name, b.normalized_name];
  if (x === y) return true;
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  if (short.length >= 6 && long.includes(short)) return true;
  return !!a.phone && a.phone === b.phone;
}

// ---- stream + normalize + dedup -------------------------------------------
type Rec = {
  id: string; name: string; normalized_name: string; place_type: string; raw_categories: string[];
  source_place_type: string; category_confidence: number; category_method: string; category_reason: string;
  lat: number; lng: number; address: string | null; locality: string | null;
  website: string | null; phone: string | null; confidence: number; updated: string | null;
  brand_name: string | null; brand_wikidata: string | null;
  sources: { source_record_id: string; raw: object; updated: string | null }[];
};

const release = await latestRelease();
const files = await placeFilesFor(release, bbox);
const [imp] = await sql`insert into dataset_imports (source_name, dataset_release, city_id, licence_metadata) values (${SOURCE}, ${release}, ${city.id}, ${sql.json(LICENCE)}) returning id`;
console.log(`${city.name}: release ${release}, files ${files.map((f) => f.id).join(", ")}`);

const stats: Stats = { bytesFetched: 0, rowGroupsRead: 0, rowGroupsTotal: 0 };
const counters = { read: 0, unmapped: 0, lowConfidence: 0, closed: 0, noName: 0, merged: 0 };
const grid = new Map<string, Rec[]>(); // ~110 m cells for proximity dedup
const cellKey = (lat: number, lng: number) => `${Math.floor(lat * 1000)}:${Math.floor(lng * 1000)}`;
const all: Rec[] = [];
const seenIds = new Set<string>();

try {
  for (const f of files) {
    for await (const p of streamPlaces(f.url, bbox, stats)) {
      counters.read++;
      if (seenIds.has(p.id)) continue;
      seenIds.add(p.id);

      const name = cleanText(p.names?.primary);
      if (!name) { counters.noName++; continue; }
      if ((p.confidence ?? 0) < MIN_CONFIDENCE) { counters.lowConfidence++; continue; }
      if (p.operating_status && p.operating_status !== "open") { counters.closed++; continue; }

      const hierarchy: string[] = p.taxonomy?.hierarchy ?? [];
      const sourcePlaceType = mapCategory(p.taxonomy?.primary ?? null, hierarchy);
      if (!sourcePlaceType) { counters.unmapped++; continue; }
      // Check the source category against the name (classify.ts); manual overrides win.
      const primaryCat: string | null = p.taxonomy?.primary ?? null;
      const ov = overrides.get(p.id);
      const cls = ov
        ? { placeType: ov.place_type, confidence: 1, method: "override", reason: ov.note ?? "manual correction" }
        : classify({ name, sourcePlaceType, sourceCategory: primaryCat,
            sourceMatchedDirectly: !!primaryCat && (anyLevel.has(primaryCat) || primaryOnly.has(primaryCat)) });
      const placeType = cls.placeType;

      const lat = (p.bbox.ymin + p.bbox.ymax) / 2, lng = (p.bbox.xmin + p.bbox.xmax) / 2;
      const addr = p.addresses?.[0];
      const updated = (p.sources ?? []).map((s: any) => s.update_time).filter(Boolean).sort().at(-1) ?? null;
      const rec: Rec = {
        id: randomUUID(), name, normalized_name: normalizeName(name), place_type: placeType, source_place_type: sourcePlaceType,
        category_confidence: cls.confidence, category_method: cls.method, category_reason: cls.reason,
        raw_categories: [p.taxonomy?.primary, ...(p.taxonomy?.alternates ?? [])].filter(Boolean),
        lat, lng, address: cleanText(addr?.freeform), locality: cleanText(addr?.locality),
        website: normalizeWebsite(p.websites?.[0]), phone: normalizePhone(p.phones?.[0]),
        brand_name: cleanText(p.brand?.names?.primary), brand_wikidata: p.brand?.wikidata ?? null,
        confidence: p.confidence ?? 0, updated,
        sources: [{
          source_record_id: p.id, updated,
          raw: { taxonomy_primary: p.taxonomy?.primary, basic_category: p.basic_category, confidence: p.confidence, datasets: (p.sources ?? []).map((s: any) => s.dataset) },
        }],
      };

      // Dedup: same normalized name + same place-type group + within DEDUP_RADIUS_M.
      const [cy, cx] = [Math.floor(lat * 1000), Math.floor(lng * 1000)];
      let dup: Rec | undefined;
      for (let dy = -1; dy <= 1 && !dup; dy++)
        for (let dx = -1; dx <= 1 && !dup; dx++)
          dup = grid.get(`${cy + dy}:${cx + dx}`)?.find((o) => isSameBusiness(o, rec));

      if (dup) {
        counters.merged++;
        dup.sources.push(...rec.sources);
        dup.phone ??= rec.phone; dup.website ??= rec.website; dup.address ??= rec.address; dup.locality ??= rec.locality;
        dup.brand_name ??= rec.brand_name; dup.brand_wikidata ??= rec.brand_wikidata;
        if (rec.confidence > dup.confidence) dup.confidence = rec.confidence;
        continue;
      }
      const k = cellKey(lat, lng);
      (grid.get(k) ?? grid.set(k, []).get(k)!).push(rec);
      all.push(rec);
    }
  }
  console.log(`Streamed ${counters.read.toLocaleString()} places, ${(stats.bytesFetched / 1e6).toFixed(1)} MB, ${stats.rowGroupsRead} row groups`);
  console.log(`Kept ${all.length.toLocaleString()} businesses | merged dups ${counters.merged} | unmapped ${counters.unmapped} | low confidence ${counters.lowConfidence} | closed ${counters.closed} | no name ${counters.noName}`);

  // ---- write to Supabase (replace this source's data for the city) --------
  await sql.begin(async (tx) => {
    await tx`delete from businesses b using source_records s
             where s.business_id = b.id and b.city_id = ${city.id} and s.source_name = ${SOURCE}`;
    for (let i = 0; i < all.length; i += BATCH) {
      const chunk = all.slice(i, i + BATCH);
      await tx`insert into businesses ${tx(chunk.map((r) => ({
        id: r.id, city_id: city.id, name: r.name, normalized_name: r.normalized_name, place_type: r.place_type,
        source_place_type: r.source_place_type, category_confidence: r.category_confidence,
        category_method: r.category_method, category_reason: r.category_reason,
        raw_categories: r.raw_categories, location: `SRID=4326;POINT(${r.lng} ${r.lat})`,
        address: r.address, locality: r.locality, website: r.website, phone: r.phone,
        confidence: r.confidence, last_seen_at: r.updated, brand_name: r.brand_name, brand_wikidata: r.brand_wikidata,
      })))}`;
      const srcRows = chunk.flatMap((r) => r.sources.map((s) => ({
        business_id: r.id, source_name: SOURCE, source_record_id: s.source_record_id, dataset_release: release,
        raw_data: s.raw, source_updated_at: s.updated, dataset_import_id: imp.id,
      })));
      await tx`insert into source_records ${tx(srcRows)}`;
      process.stdout.write(`\r  inserted ${Math.min(i + BATCH, all.length).toLocaleString()} / ${all.length.toLocaleString()}`);
    }
    console.log();

    // ---- coverage stats ---------------------------------------------------
    await refreshCityCoverage(tx, city.id, release);
    await tx`update cities set last_data_refresh = now(), coverage_status = 'partial', updated_at = now() where id = ${city.id}`;
    await tx`update dataset_imports set status = 'completed', finished_at = now(), records_read = ${counters.read},
             records_imported = ${all.length}, records_merged = ${counters.merged} where id = ${imp.id}`;
  });

  const [size] = await sql`select pg_size_pretty(pg_database_size(current_database())) as db_size`;
  console.log(`Done. Database size now: ${size.db_size}`);
} catch (e) {
  await sql`update dataset_imports set status = 'failed', finished_at = now(), error = ${String(e)} where id = ${imp.id}`;
  throw e;
} finally {
  await sql.end();
}
