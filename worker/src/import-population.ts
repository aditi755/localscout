// Import modelled resident population for one or more cities.
//   npm run population -- ghs pune bengaluru delhi-ncr     (default source: GHS-POP 2025)
//   npm run population -- hrsl pune                         (Meta HRSL, for comparison)
//
// ghs  — JRC GHS-POP R2023A, epoch 2025, 3 arc-second (~100 m), WGS84, CC BY 4.0.
//        Population distributed by built-up VOLUME (handles apartment areas better).
//        Tiles are deflate-zipped, so each needed tile is downloaded once into MEMORY,
//        inflated in memory, and read; nothing is written to disk.
// hrsl — Meta/CIESIN High Resolution Settlement Layer v1.5, 1 arc-second (~30 m), CC BY 4.0.
//        Cloud-Optimized GeoTIFFs read via HTTP range requests.
// Both are summed into ~150–180 m cells and stored in population_cells (replacing the city's rows).
import { inflateRawSync } from "node:zlib";
import { fromArrayBuffer, fromUrl, type GeoTIFFImage } from "geotiff";
import { getCity, type BBox, type City } from "./config/cities.ts";
import { sql } from "./db/sql.ts";
import { intersects } from "./overture/release.ts";

type Source = "ghs" | "hrsl";
type Cell = { lat: number; lng: number; pop: number };

const SOURCES = {
  ghs: {
    agg: 2, // 2x2 of 3" -> 6" (~180 m)
    version: "GHS-POP R2023A E2025 3ss V1.0",
    licence: {
      licence: "CC BY 4.0",
      provider: "European Commission, Joint Research Centre (JRC)",
      dataset: "GHS-POP R2023A — GHS population grid, epoch 2025, 3 arc-seconds",
      citation: "Schiavina M., Freire S., Carioli A., MacManus K. (2023): GHS-POP R2023A. European Commission, JRC.",
      url: "https://human-settlement.emergency.copernicus.eu/download.php?ds=pop",
      note: "Modelled estimate for 2025, disaggregated from census data using built-up volume.",
    },
  },
  hrsl: {
    agg: 5, // 5x5 of 1" -> 5" (~150 m)
    version: "HRSL general v1.5",
    licence: {
      licence: "CC BY 4.0",
      provider: "Meta and CIESIN, Columbia University",
      dataset: "High Resolution Settlement Layer (HRSL), general population",
      url: "https://registry.opendata.aws/dataforgood-fb-hrsl/",
      note: "Modelled estimate; base year 2015–2020 depending on product version.",
    },
  },
} as const;

const GHS_TILES = "https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_POP_GLOBE_R2023A/GHS_POP_E2025_GLOBE_R2023A_4326_3ss/V1-0/tiles/";
const HRSL_BASE = "https://dataforgood-fb-data.s3.amazonaws.com/hrsl-cogs/hrsl_general/";
const BATCH = 5000;

// ---- network: retries + byte counter (geotiff's fromUrl uses the global fetch) ----------
let bytesFetched = 0;
const realFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await realFetch(input, init);
      if (res.status >= 500 && attempt < 6) throw new Error(`HTTP ${res.status}`);
      return res;
    } catch (e) {
      if (attempt >= 6) throw e;
      const wait = Math.min(30_000, 1000 * 2 ** attempt);
      console.warn(`\n  network error (${(e as Error).message}); retry ${attempt}/5 in ${wait / 1000}s`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}) as typeof fetch;

// ---- shared: sum a bbox window of a population raster into AGG x AGG cells --------------
async function aggregate(img: GeoTIFFImage, bbox: BBox, agg: number): Promise<Cell[]> {
  const [ox, oy] = img.getOrigin();
  const [rx, ry] = img.getResolution(); // ry < 0
  const W = img.getWidth(), H = img.getHeight();
  const c0 = Math.max(0, Math.floor((bbox.xmin - ox) / rx / agg) * agg);
  const c1 = Math.min(W, Math.ceil((bbox.xmax - ox) / rx / agg) * agg);
  const r0 = Math.max(0, Math.floor((bbox.ymax - oy) / ry / agg) * agg);
  const r1 = Math.min(H, Math.ceil((bbox.ymin - oy) / ry / agg) * agg);
  if (c1 <= c0 || r1 <= r0) return [];
  const width = c1 - c0, cellCols = Math.ceil(width / agg), strip = agg * 128;
  const out: Cell[] = [];
  for (let rs = r0; rs < r1; rs += strip) {
    const re = Math.min(r1, rs + strip);
    const [band] = (await img.readRasters({ window: [c0, rs, c1, re] })) as unknown as ArrayLike<number>[];
    const rows = re - rs, cellRows = Math.ceil(rows / agg);
    const sums = new Float64Array(cellRows * cellCols);
    for (let y = 0; y < rows; y++) {
      const base = y * width, cy = Math.floor(y / agg) * cellCols;
      for (let x = 0; x < width; x++) {
        const v = band[base + x];
        if (v > 0) sums[cy + Math.floor(x / agg)] += v; // skips NaN / negative nodata
      }
    }
    for (let cy = 0; cy < cellRows; cy++)
      for (let cx = 0; cx < cellCols; cx++) {
        const pop = sums[cy * cellCols + cx];
        if (pop < 0.5) continue;
        const lng = ox + (c0 + cx * agg + agg / 2) * rx;
        const lat = oy + (rs + cy * agg + agg / 2) * ry;
        if (lng < bbox.xmin || lng > bbox.xmax || lat < bbox.ymin || lat > bbox.ymax) continue;
        out.push({ lat, lng, pop: Math.round(pop * 10) / 10 });
      }
  }
  return out;
}

// ---- GHS-POP: 10° tiles, zipped; fetched into memory once per tile ----------------------
const ghsTileCache = new Map<string, GeoTIFFImage>();

function ghsTileIds(b: BBox): string[] {
  const ids: string[] = [];
  for (let r = Math.floor((90 - b.ymax) / 10) + 1; r <= Math.floor((90 - b.ymin) / 10) + 1; r++)
    for (let c = Math.floor((b.xmin + 180) / 10) + 1; c <= Math.floor((b.xmax + 180) / 10) + 1; c++) ids.push(`R${r}_C${c}`);
  return ids;
}

async function ghsTile(id: string): Promise<GeoTIFFImage> {
  const cached = ghsTileCache.get(id);
  if (cached) return cached;
  const url = `${GHS_TILES}GHS_POP_E2025_GLOBE_R2023A_4326_3ss_V1_0_${id}.zip`;
  console.log(`  downloading ${id} into memory…`);
  const zip = Buffer.from(await (await fetch(url)).arrayBuffer());
  bytesFetched += zip.byteLength;
  // Find the .tif entry via the central directory, then inflate it in memory.
  const eocd = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let p = zip.readUInt32LE(eocd + 16);
  for (;;) {
    if (zip.readUInt32LE(p) !== 0x02014b50) throw new Error(`No .tif in ${id}`);
    const method = zip.readUInt16LE(p + 10), csize = zip.readUInt32LE(p + 20);
    const nlen = zip.readUInt16LE(p + 28), xlen = zip.readUInt16LE(p + 30), clen = zip.readUInt16LE(p + 32);
    const lho = zip.readUInt32LE(p + 42);
    const name = zip.toString("utf8", p + 46, p + 46 + nlen);
    if (name.endsWith(".tif")) {
      const dataStart = lho + 30 + zip.readUInt16LE(lho + 26) + zip.readUInt16LE(lho + 28);
      const raw = zip.subarray(dataStart, dataStart + csize);
      const tif = method === 0 ? raw : inflateRawSync(raw);
      const ab = tif.buffer.slice(tif.byteOffset, tif.byteOffset + tif.byteLength) as ArrayBuffer;
      const img = await (await fromArrayBuffer(ab)).getImage();
      ghsTileCache.set(id, img);
      return img;
    }
    p += 46 + nlen + xlen + clen;
  }
}

async function ghsCells(city: City): Promise<Cell[]> {
  const cells: Cell[] = [];
  for (const id of ghsTileIds(city.bbox)) cells.push(...(await aggregate(await ghsTile(id), city.bbox, SOURCES.ghs.agg)));
  return cells;
}

// ---- HRSL: COG tiles listed in a VRT, read by HTTP range requests ------------------------
async function hrslCells(city: City): Promise<Cell[]> {
  const xml = await (await fetch(`${HRSL_BASE}hrsl_general-latest.vrt`)).text();
  const [x0, dx, , y0, , dy] = xml.match(/<GeoTransform>([^<]*)</)![1].split(",").map(Number);
  const tiles = [...xml.matchAll(/<SourceFilename[^>]*>([^<]*)<\/SourceFilename>[\s\S]*?<DstRect xOff="(\d+)" yOff="(\d+)" xSize="(\d+)" ySize="(\d+)"/g)]
    .map((m) => {
      const [xo, yo, xs, ys] = [m[2], m[3], m[4], m[5]].map(Number);
      return { file: m[1], bbox: { xmin: x0 + xo * dx, xmax: x0 + (xo + xs) * dx, ymax: y0 + yo * dy, ymin: y0 + (yo + ys) * dy } };
    })
    .filter((t) => intersects(t.bbox, city.bbox));
  const cells: Cell[] = [];
  for (const t of tiles) {
    const img = await (await fromUrl(HRSL_BASE + t.file, { allowFullFile: false })).getImage();
    cells.push(...(await aggregate(img, city.bbox, SOURCES.hrsl.agg)));
  }
  return cells;
}

// ---- main ---------------------------------------------------------------------------
const args = process.argv.slice(2);
const source: Source = args[0] === "hrsl" || args[0] === "ghs" ? (args.shift() as Source) : "ghs";
if (!args.length) throw new Error("Usage: npm run population -- [ghs|hrsl] <city-slug> [...]");

for (const slug of args) {
  const city = await getCity(slug);
  const t0 = Date.now();
  const cells = source === "ghs" ? await ghsCells(city) : await hrslCells(city);
  if (!cells.length) throw new Error(`No population cells for ${slug}`);
  const total = cells.reduce((a, c) => a + c.pop, 0);
  await sql.begin(async (tx) => {
    const [imp] = await tx`insert into dataset_imports (source_name, dataset_release, city_id, status, records_read, records_imported, finished_at, licence_metadata)
      values (${`population-${source}`}, ${SOURCES[source].version}, ${city.id}, 'completed', ${cells.length}, ${cells.length}, now(), ${tx.json(SOURCES[source].licence)}) returning id`;
    await tx`delete from population_cells where city_id = ${city.id}`;
    for (let i = 0; i < cells.length; i += BATCH) {
      await tx`insert into population_cells ${tx(cells.slice(i, i + BATCH).map((c) => ({
        city_id: city.id, location: `SRID=4326;POINT(${c.lng} ${c.lat})`, population: c.pop, dataset_import_id: imp.id,
      })))}`;
    }
  });
  console.log(`${city.name} [${source}]: ${cells.length.toLocaleString()} cells, ≈${Math.round(total).toLocaleString()} residents, ${((Date.now() - t0) / 1000).toFixed(0)}s, ${(bytesFetched / 1e6).toFixed(0)} MB downloaded so far`);
}
await sql.end();
