// Import searchable locality / neighbourhood names for a city.  Usage: npm run localities -- pune
// Sources: Overture divisions (primary, streamed) + OpenStreetMap place nodes via one small
// Overpass query (if the public servers are busy, stops rather than lose OSM names saved earlier)
// + names from config/extra-localities.ts, placed using the addresses of businesses already imported.
// Run `npm run areas -- <city>` afterwards: suggested areas are named after these localities.
import { asyncBufferFromUrl, parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";
import { getCity, type BBox } from "./config/cities.ts";
import { EXTRA_LOCALITIES } from "./config/extra-localities.ts";
import { sql } from "./db/sql.ts";
import { metresBetween, normalizeName } from "./normalize.ts";
import { latestRelease } from "./overture/release.ts";
import { retryFetch } from "./overture/retry-fetch.ts";
import { streamPlaces, type Stats } from "./overture/stream-places.ts";

type Loc = { name: string; kind: string; rank: number; lat: number; lng: number; source: string; sourceId: string };

// Lower rank = shown first. Unknown kinds are skipped.
const OVERTURE_RANK: Record<string, number> = {
  macrohood: 1, neighborhood: 2, "locality/town": 2, "locality/village": 3, "locality/": 3, microhood: 4, "locality/hamlet": 5,
};
const OSM_RANK: Record<string, number> = { suburb: 1, quarter: 2, neighbourhood: 2, town: 2, village: 3, locality: 4, hamlet: 5 };
const SKIP_NAME = /^ward\s*\d+$/i;
const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"];

const slug = process.argv[2];
if (!slug) throw new Error("Usage: npm run localities -- <city-slug>");
const city = await getCity(slug);
const release = await latestRelease();

async function overtureLocalities(bbox: BBox): Promise<Loc[]> {
  const idx = await asyncBufferFromUrl({ url: `https://stac.overturemaps.org/${release}/collections.parquet`, fetch: retryFetch });
  const rows = (await parquetReadObjects({ file: idx, compressors, columns: ["collection", "assets"] })) as any[];
  const href = rows.find((r) => r.collection === "division")?.assets.aws.href;
  if (!href) throw new Error("No division file in release");
  const stats: Stats = { bytesFetched: 0, rowGroupsRead: 0, rowGroupsTotal: 0 };
  const out: Loc[] = [];
  for await (const d of streamPlaces(href, bbox, stats, ["id", "names", "subtype", "class", "bbox"])) {
    const kind = d.subtype === "locality" ? `locality/${d.class ?? ""}` : d.subtype;
    const rank = OVERTURE_RANK[kind];
    if (rank === undefined) continue;
    const common = d.names?.common;
    const en = common && typeof common === "object" && !Array.isArray(common) ? common.en : undefined;
    const name: string | undefined = en ?? d.names?.primary;
    if (!name || SKIP_NAME.test(name)) continue;
    out.push({ name, kind, rank, lat: (d.bbox.ymin + d.bbox.ymax) / 2, lng: (d.bbox.xmin + d.bbox.xmax) / 2, source: "overture", sourceId: d.id });
  }
  console.log(`  overture: ${out.length} localities (${(stats.bytesFetched / 1e6).toFixed(1)} MB)`);
  return out;
}

async function osmLocalities(bbox: BBox): Promise<Loc[]> {
  const q = `[out:json][timeout:60];node["place"~"^(suburb|neighbourhood|quarter|locality|village|hamlet|town)$"]["name"](${bbox.ymin},${bbox.xmin},${bbox.ymax},${bbox.xmax});out;`;
  for (let attempt = 0; attempt < 6; attempt++) {
    const ep = OVERPASS[attempt % OVERPASS.length];
    try {
      const res = await fetch(ep, { method: "POST", body: new URLSearchParams({ data: q }), headers: { "User-Agent": "place-name-import/0.1" }, signal: AbortSignal.timeout(90_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const j = (await res.json()) as { elements: { id: number; lat: number; lon: number; tags: Record<string, string> }[] };
      const out = j.elements.flatMap((e) => {
        const name = e.tags["name:en"] ?? e.tags.name;
        const rank = OSM_RANK[e.tags.place];
        if (!name || rank === undefined || SKIP_NAME.test(name)) return [];
        return [{ name, kind: e.tags.place, rank, lat: e.lat, lng: e.lon, source: "osm", sourceId: `node/${e.id}` }];
      });
      console.log(`  osm: ${out.length} place nodes`);
      return out;
    } catch (e) {
      const wait = 5000 * 2 ** attempt;
      console.warn(`  overpass ${new URL(ep).host} failed (${(e as Error).message}); retry in ${wait / 1000}s`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  console.warn("  osm: Overpass unavailable");
  return [];
}

// A name is only placed if enough businesses mention it and they sit close together.
const MIN_MENTIONS = 15;
const MAX_SPREAD_M = 4000;
async function addressLocalities(): Promise<Loc[]> {
  const extra = Object.entries(EXTRA_LOCALITIES[slug] ?? {});
  if (!extra.length) return [];
  const biz = (await sql<{ name: string; address: string | null; lat: number; lng: number }[]>`
    select name, address, st_y(location::geometry) lat, st_x(location::geometry) lng from businesses where city_id = ${city.id}`)
    .map((b) => ({ lat: b.lat, lng: b.lng, text: ` ${normalizeName(b.name)} | ${normalizeName(b.address ?? "")} ` }));
  const at = (xs: number[], q: number) => xs.sort((a, b) => a - b)[Math.floor(xs.length * q)];
  const out: Loc[] = [];
  for (const [name, spellings] of extra) {
    const hits = biz.filter((b) => spellings.some((s) => b.text.includes(` ${s} `)));
    if (hits.length < MIN_MENTIONS) { console.warn(`  skipped ${name}: only ${hits.length} businesses mention it`); continue; }
    const lat = at(hits.map((h) => h.lat), 0.5), lng = at(hits.map((h) => h.lng), 0.5);
    const spread = at(hits.map((h) => metresBetween(h.lat, h.lng, lat, lng)), 0.75);
    if (spread > MAX_SPREAD_M) { console.warn(`  skipped ${name}: businesses too scattered (${Math.round(spread)} m)`); continue; }
    out.push({ name, kind: "neighborhood", rank: 2, lat, lng, source: "addresses", sourceId: `addresses/${normalizeName(name)}` });
  }
  console.log(`  addresses: ${out.length} of ${extra.length} extra names placed`);
  return out;
}

const osm = await osmLocalities(city.bbox);
const [{ n: savedOsm }] = await sql<{ n: number }[]>`select count(*)::int n from localities where city_id = ${city.id} and source_name = 'osm'`;
if (!osm.length && savedOsm) throw new Error(`OpenStreetMap is unavailable and ${savedOsm} names from it are already saved. Nothing was changed; try again later.`);
const all = [...(await overtureLocalities(city.bbox)), ...osm, ...(await addressLocalities())];

// Dedup: same normalized name within 1.5 km -> keep the better-ranked one.
all.sort((a, b) => a.rank - b.rank);
const kept: Loc[] = [];
for (const l of all) {
  const n = normalizeName(l.name);
  if (kept.some((k) => normalizeName(k.name) === n && metresBetween(k.lat, k.lng, l.lat, l.lng) < 1500)) continue;
  kept.push(l);
}

const bySource = (s: string) => kept.filter((k) => k.source === s).length;
await sql.begin(async (tx) => {
  const imports: Record<string, string> = {};
  for (const [source, licence] of [
    ["overture", { licence: "ODbL-1.0 / CDLA-Permissive-2.0 (per source)", provider: "Overture Maps Foundation" }],
    ["osm", { licence: "ODbL-1.0", provider: "OpenStreetMap contributors", attribution: "© OpenStreetMap contributors" }],
    ["addresses", { licence: "Derived from imported business addresses", provider: "Overture Maps Foundation" }],
  ] as const) {
    if (!bySource(source)) continue;
    const [imp] = await tx`insert into dataset_imports (source_name, dataset_release, city_id, status, records_imported, finished_at, licence_metadata)
      values (${`${source}-localities`}, ${source === "osm" ? new Date().toISOString().slice(0, 10) : release}, ${city.id}, 'completed', ${bySource(source)}, now(), ${tx.json(licence)}) returning id`;
    imports[source] = imp.id;
  }
  await tx`delete from localities where city_id = ${city.id}`;
  if (kept.length) {
    await tx`insert into localities ${tx(kept.map((l) => ({
      city_id: city.id, name: l.name, kind: l.kind, rank: l.rank, location: `SRID=4326;POINT(${l.lng} ${l.lat})`,
      source_name: l.source, source_record_id: l.sourceId, dataset_import_id: imports[l.source],
    })))}`;
  }
});
console.log(`${city.name}: ${kept.length} localities saved (overture ${bySource("overture")}, osm ${bySource("osm")}, addresses ${bySource("addresses")})`);
await sql.end();
