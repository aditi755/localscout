// Shared raster helpers: retrying fetch (also used by geotiff's range requests),
// JRC GHSL zipped tiles read into memory, and Meta HRSL COG tiles.
import { inflateRawSync } from "node:zlib";
import { fromArrayBuffer, type GeoTIFFImage } from "geotiff";
import type { BBox } from "../config/cities.ts";
import { intersects } from "../overture/release.ts";

export const download = { bytes: 0 };

/** Wrap the global fetch (geotiff uses it) with retries + a byte counter. Call once per process. */
export function installRetryingFetch() {
  const realFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    for (let attempt = 1; ; attempt++) {
      try {
        const res = await realFetch(input, init);
        if (res.status >= 500 && attempt < 6) throw new Error(`HTTP ${res.status}`);
        const len = Number(res.headers.get("content-length") ?? 0);
        if (len) download.bytes += len;
        return res;
      } catch (e) {
        if (attempt >= 6) throw e;
        const wait = Math.min(30_000, 1000 * 2 ** attempt);
        console.warn(`\n  network error (${(e as Error).message}); retry ${attempt}/5 in ${wait / 1000}s`);
        await new Promise((r) => setTimeout(r, wait));
      }
    }
  }) as typeof fetch;
}

// ---- JRC GHSL: 10° x 10° tiles (R = row from 90°N, C = column from 180°W), deflate-zipped ----

export function ghslTileIds(b: BBox): string[] {
  const ids: string[] = [];
  for (let r = Math.floor((90 - b.ymax) / 10) + 1; r <= Math.floor((90 - b.ymin) / 10) + 1; r++)
    for (let c = Math.floor((b.xmin + 180) / 10) + 1; c <= Math.floor((b.xmax + 180) / 10) + 1; c++) ids.push(`R${r}_C${c}`);
  return ids;
}

const zipCache = new Map<string, GeoTIFFImage>();

/** Release in-memory tiles (call when moving to cities on a different tile). */
export function clearZipCache() {
  zipCache.clear();
}

/** Download a GHSL tile zip into memory, inflate its .tif in memory, return the image. Nothing touches disk. */
export async function zippedGeoTiff(url: string): Promise<GeoTIFFImage> {
  const cached = zipCache.get(url);
  if (cached) return cached;
  const zip = Buffer.from(await (await fetch(url)).arrayBuffer());
  const eocd = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let p = zip.readUInt32LE(eocd + 16);
  for (;;) {
    if (zip.readUInt32LE(p) !== 0x02014b50) throw new Error(`No .tif inside ${url}`);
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
      zipCache.set(url, img);
      return img;
    }
    p += 46 + nlen + xlen + clen;
  }
}

// ---- Meta HRSL: COG tiles listed in a per-layer VRT (read by HTTP range requests) ------

export const HRSL_BASE = "https://dataforgood-fb-data.s3.amazonaws.com/hrsl-cogs/";

export async function hrslTileUrls(layer: string, bbox: BBox): Promise<string[]> {
  const xml = await (await fetch(`${HRSL_BASE}${layer}/${layer}-latest.vrt`)).text();
  const [x0, dx, , y0, , dy] = xml.match(/<GeoTransform>([^<]*)</)![1].split(",").map(Number);
  return [...xml.matchAll(/<SourceFilename[^>]*>([^<]*)<\/SourceFilename>[\s\S]*?<DstRect xOff="(\d+)" yOff="(\d+)" xSize="(\d+)" ySize="(\d+)"/g)]
    .filter((m) => {
      const [xo, yo, xs, ys] = [m[2], m[3], m[4], m[5]].map(Number);
      return intersects({ xmin: x0 + xo * dx, xmax: x0 + (xo + xs) * dx, ymax: y0 + yo * dy, ymin: y0 + (yo + ys) * dy }, bbox);
    })
    .map((m) => `${HRSL_BASE}${layer}/${m[1]}`);
}

/**
 * Visit every pixel of an image inside a bbox (in strips), calling fn(lat, lng, value) with the
 * pixel centre. Values that are NaN / nodata are passed through; callers filter.
 */
export async function forEachPixel(img: GeoTIFFImage, bbox: BBox, fn: (lat: number, lng: number, v: number) => void) {
  const [ox, oy] = img.getOrigin();
  const [rx, ry] = img.getResolution(); // ry < 0
  const W = img.getWidth(), H = img.getHeight();
  const c0 = Math.max(0, Math.floor((bbox.xmin - ox) / rx)), c1 = Math.min(W, Math.ceil((bbox.xmax - ox) / rx));
  const r0 = Math.max(0, Math.floor((bbox.ymax - oy) / ry)), r1 = Math.min(H, Math.ceil((bbox.ymin - oy) / ry));
  if (c1 <= c0 || r1 <= r0) return;
  const width = c1 - c0, strip = 512;
  for (let rs = r0; rs < r1; rs += strip) {
    const re = Math.min(r1, rs + strip);
    const [band] = (await img.readRasters({ window: [c0, rs, c1, re] })) as unknown as ArrayLike<number>[];
    for (let y = 0; y < re - rs; y++) {
      const lat = oy + (rs + y + 0.5) * ry;
      for (let x = 0; x < width; x++) fn(lat, ox + (c0 + x + 0.5) * rx, band[y * width + x]);
    }
  }
}
