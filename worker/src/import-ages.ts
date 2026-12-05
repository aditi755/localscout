// Import 2026 resident age mix.  Usage: npm run ages -- pune bengaluru delhi-ncr
//
// Source: WorldPop Global2 R2025A, age/sex structures, year 2026, India, 1 km, constrained,
// UN-adjusted (CC BY 4.0). One GeoTIFF per age band (~15 MB each, whole of India). The server
// ignores HTTP range requests, so each file is fetched whole INTO MEMORY, the city windows are
// read, and the file is released before the next. Nothing is written to disk.
//
// Age shares inside WorldPop come from sub-national census age ratios projected to 2026 and
// aligned with UN national estimates — use them as SHARES; the head count stays GHS-POP.
import { fromArrayBuffer } from "geotiff";
import { getCity, type City } from "./config/cities.ts";
import { sql } from "./db/sql.ts";
import { download, forEachPixel, installRetryingFetch } from "./raster/sources.ts";

installRetryingFetch();

const YEAR = 2026;
const BASE = `https://data.worldpop.org/GIS/AgeSex_structures/Global_2015_2030/R2025A/${YEAR}/IND/v1/1km_ua/constrained/`;
const file = (code: string) => `${BASE}ind_${code}_${YEAR}_CN_1km_R2025A_UA_v1.tif`;
const LICENCE = {
  licence: "CC BY 4.0", provider: "WorldPop, University of Southampton",
  dataset: `WorldPop Global2 R2025A age/sex structures, ${YEAR}, 1 km, constrained, UN-adjusted`,
  url: "https://hub.worldpop.org/geodata/listing?id=140",
  note: "Modelled estimate. Projected from sub-national census age ratios and aligned to UN World Population Prospects national totals.",
};

// Group -> WorldPop band codes (t = both sexes, f = female; number = start age of the band).
const band = (s: "t" | "f", ...ages: number[]) => ages.map((a) => `${s}_${String(a).padStart(2, "0")}`);
const ALL_AGES = [0, 1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90];
const GROUPS = {
  children_0_14: band("t", 0, 1, 5, 10),
  youth_15_24: band("t", 15, 20),
  young_adults_25_34: band("t", 25, 30),
  adults_35_59: band("t", 35, 40, 45, 50, 55),
  elderly_60p: band("t", 60, 65, 70, 75, 80, 85, 90),
  women_15_59: band("f", 15, 20, 25, 30, 35, 40, 45, 50, 55),
} as const;
type Group = keyof typeof GROUPS;
const GROUP_KEYS = Object.keys(GROUPS) as Group[];
// total = sum of all "t" bands, which is exactly the union of the first five groups.
const codeToGroups = new Map<string, Group[]>();
for (const g of GROUP_KEYS) for (const c of GROUPS[g]) codeToGroups.set(c, [...(codeToGroups.get(c) ?? []), g]);
if (band("t", ...ALL_AGES).some((c) => !codeToGroups.has(c))) throw new Error("age groups don't cover all bands");

// per city: pixel key -> [lat, lng, total, ...groups]
type Acc = Float64Array;
const slugs = process.argv.slice(2);
if (!slugs.length) throw new Error("Usage: npm run ages -- <city-slug> [...]");
const cities: City[] = await Promise.all(slugs.map(getCity));
const acc = new Map<string, Map<string, Acc>>(cities.map((c) => [c.id, new Map()]));

const codes = [...codeToGroups.keys()];
const t0 = Date.now();
for (let i = 0; i < codes.length; i++) {
  const code = codes[i];
  const groups = codeToGroups.get(code)!;
  const isTotal = code.startsWith("t_");
  let buf: ArrayBuffer | null = await (await fetch(file(code))).arrayBuffer();
  const img = await (await fromArrayBuffer(buf)).getImage();
  for (const city of cities) {
    const m = acc.get(city.id)!;
    await forEachPixel(img, city.bbox, (lat, lng, v) => {
      if (!(v > 0)) return;
      const k = `${lat.toFixed(5)}:${lng.toFixed(5)}`;
      let a = m.get(k);
      if (!a) { a = new Float64Array(3 + GROUP_KEYS.length); a[0] = lat; a[1] = lng; m.set(k, a); }
      if (isTotal) a[2] += v;
      for (const g of groups) a[3 + GROUP_KEYS.indexOf(g)] += v;
    });
  }
  buf = null; // release before the next file
  process.stdout.write(`\r  file ${i + 1}/${codes.length} (${code}) | ${(download.bytes / 1e6).toFixed(0)} MB downloaded, memory only`);
}
console.log();

for (const city of cities) {
  const rows = [...acc.get(city.id)!.values()].filter((a) => a[2] >= 1);
  await sql.begin(async (tx) => {
    const [imp] = await tx`insert into dataset_imports (source_name, dataset_release, city_id, status, records_imported, finished_at, licence_metadata)
      values ('worldpop-age', ${`WorldPop Global2 R2025A ${YEAR} 1km UA`}, ${city.id}, 'completed', ${rows.length}, now(), ${tx.json(LICENCE)}) returning id`;
    await tx`delete from age_cells where city_id = ${city.id}`;
    for (let i = 0; i < rows.length; i += 5000) {
      await tx`insert into age_cells ${tx(rows.slice(i, i + 5000).map((a) => ({
        city_id: city.id, location: `SRID=4326;POINT(${a[1]} ${a[0]})`, total: r1(a[2]),
        ...Object.fromEntries(GROUP_KEYS.map((g, j) => [g, r1(a[3 + j])])),
        dataset_import_id: imp.id,
      })))}`;
    }
  });
  const total = rows.reduce((s, a) => s + a[2], 0);
  const share = (j: number) => `${((100 * rows.reduce((s, a) => s + a[3 + j], 0)) / total).toFixed(1)}%`;
  console.log(`${city.name}: ${rows.length.toLocaleString()} cells, ${Math.round(total).toLocaleString()} people (${YEAR}) | ` +
    GROUP_KEYS.map((g, j) => `${g} ${share(j)}`).join(", "));
}
console.log(`Total downloaded: ${(download.bytes / 1e6).toFixed(0)} MB in ${((Date.now() - t0) / 1000).toFixed(0)}s (memory only, nothing saved to disk)`);
await sql.end();

function r1(n: number) { return Math.round(n * 10) / 10; }
