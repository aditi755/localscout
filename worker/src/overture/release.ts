// Discover the latest Overture release and the place files that intersect a bbox,
// using the public STAC catalog (no hardcoded release date).
import { asyncBufferFromUrl, parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";
import type { BBox } from "../config/cities.ts";
import { retryFetch } from "./retry-fetch.ts";

const STAC_ROOT = "https://stac.overturemaps.org";

export async function latestRelease(): Promise<string> {
  const res = await retryFetch(`${STAC_ROOT}/catalog.json`);
  if (!res.ok) throw new Error(`STAC catalog: HTTP ${res.status}`);
  const cat = (await res.json()) as { latest?: string };
  if (!cat.latest) throw new Error("STAC catalog has no 'latest' release");
  return cat.latest;
}

export type PlaceFile = { id: string; url: string; bytes: number };

export async function placeFilesFor(release: string, bbox: BBox): Promise<PlaceFile[]> {
  const file = await asyncBufferFromUrl({ url: `${STAC_ROOT}/${release}/collections.parquet`, fetch: retryFetch });
  const rows = (await parquetReadObjects({ file, compressors, columns: ["id", "collection", "assets", "bbox"] })) as any[];
  return rows
    .filter((r) => r.collection === "place" && intersects(r.bbox, bbox))
    .map((r) => ({ id: r.id, url: r.assets.aws.href, bytes: Number(r.assets.aws["file:size"]) }));
}

export function intersects(a: BBox, b: BBox) {
  return a.xmin <= b.xmax && a.xmax >= b.xmin && a.ymin <= b.ymax && a.ymax >= b.ymin;
}
