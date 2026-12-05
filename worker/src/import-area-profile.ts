// Import neighbourhood character (built-up level) for cities.  Usage: npm run area-profile -- pune bengaluru delhi-ncr
//
// Source: JRC GHS-BUILT-H R2023A average gross building height, epoch 2018, ~100 m (CC BY 4.0).
// This is building volume spread over the whole ~100 m square, NOT a floor count: use it only as a
// relative "more / less built-up than the city" signal. Tiles are deflate-zipped, so each 10° tile
// is downloaded into MEMORY once, inflated in memory and released before the next tile.
// Nothing is written to disk. Values are summed onto a 15 arc-second (~450 m) grid and stored in
// area_profile_cells (replacing the city's rows).
// (Resident age mix is a separate import: npm run ages, WorldPop 2026.)
import { getCity, type City } from "./config/cities.ts";
import { sql } from "./db/sql.ts";
import { clearZipCache, download, forEachPixel, ghslTileIds, installRetryingFetch, zippedGeoTiff } from "./raster/sources.ts";

installRetryingFetch();

const GRID = 240; // cells per degree -> 15 arc-seconds
// Legacy sub-cell bands (gross index thresholds; not floors — not displayed in the app).
const LOW_MAX = 7, MID_MAX = 15;
const GHS_H = "https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_BUILT_H_GLOBE_R2023A/GHS_BUILT_H_AGBH_E2018_GLOBE_R2023A_4326_3ss/V1-0/tiles/GHS_BUILT_H_AGBH_E2018_GLOBE_R2023A_4326_3ss_V1_0_";
const LICENCE = { licence: "CC BY 4.0", provider: "European Commission, Joint Research Centre (JRC)", dataset: "GHS-BUILT-H R2023A, average gross building height, epoch 2018, 3 arc-seconds", url: "https://human-settlement.emergency.copernicus.eu/download.php?ds=builtH" };

// accumulator per 15" cell: [built, low, mid, high, heightSum]
type Acc = Float64Array;
const keyOf = (lat: number, lng: number) => `${Math.floor(lat * GRID)}:${Math.floor(lng * GRID)}`;

async function ghsHeight(city: City, acc: Map<string, Acc>) {
  for (const id of ghslTileIds(city.bbox)) {
    const img = await zippedGeoTiff(`${GHS_H}${id}.zip`);
    await forEachPixel(img, city.bbox, (lat, lng, v) => {
      if (!(v > 0)) return;
      const k = keyOf(lat, lng);
      const a = acc.get(k) ?? acc.set(k, new Float64Array(5)).get(k)!;
      a[0]++;
      if (v < LOW_MAX) a[1]++; else if (v < MID_MAX) a[2]++; else a[3]++;
      a[4] += v;
    });
  }
  console.log(`  ${city.name}: building heights done | ${(download.bytes / 1e6).toFixed(1)} MB downloaded so far`);
}

const slugs = process.argv.slice(2);
if (!slugs.length) throw new Error("Usage: npm run area-profile -- <city-slug> [...]");
const cities = await Promise.all(slugs.map(getCity));
// Process cities that share a GHSL tile together, so each tile is downloaded once and then freed.
cities.sort((a, b) => ghslTileIds(a.bbox).join().localeCompare(ghslTileIds(b.bbox).join()));

let lastTiles = "";
for (const city of cities) {
  const tiles = ghslTileIds(city.bbox).join();
  if (tiles !== lastTiles) { clearZipCache(); lastTiles = tiles; }
  const t0 = Date.now();
  const acc = new Map<string, Acc>();
  await ghsHeight(city, acc);

  const rows = [...acc]
    .map(([k, a]) => {
      const [ky, kx] = k.split(":").map(Number);
      return { lat: (ky + 0.5) / GRID, lng: (kx + 0.5) / GRID, a };
    })
    .filter(({ lat, lng, a }) => a[0] > 0 &&
      lng >= city.bbox.xmin && lng <= city.bbox.xmax && lat >= city.bbox.ymin && lat <= city.bbox.ymax);

  await sql.begin(async (tx) => {
    const [imp] = await tx`insert into dataset_imports (source_name, dataset_release, city_id, status, records_imported, finished_at, licence_metadata)
      values ('ghs-built-h', 'GHS-BUILT-H R2023A E2018', ${city.id}, 'completed', ${rows.length}, now(), ${tx.json(LICENCE)}) returning id`;
    await tx`delete from area_profile_cells where city_id = ${city.id}`;
    for (let i = 0; i < rows.length; i += 5000) {
      await tx`insert into area_profile_cells ${tx(rows.slice(i, i + 5000).map(({ lat, lng, a }) => ({
        city_id: city.id, location: `SRID=4326;POINT(${lng} ${lat})`,
        built_subcells: a[0], low_rise: a[1], mid_rise: a[2], high_rise: a[3], height_sum: Math.round(a[4] * 10) / 10,
        dataset_import_id: imp.id,
      })))}`;
    }
  });
  console.log(`${city.name}: ${rows.length.toLocaleString()} cells | ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
clearZipCache();
console.log(`Total downloaded: ${(download.bytes / 1e6).toFixed(0)} MB (memory only, nothing saved to disk)`);
await sql.end();
