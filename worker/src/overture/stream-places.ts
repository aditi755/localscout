// Stream Overture places inside a bbox straight from cloud storage.
// Only row groups whose bbox statistics overlap the target are fetched (HTTP range requests);
// nothing is written to disk.
import { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects, type AsyncBuffer } from "hyparquet";
import { compressors } from "hyparquet-compressors";
import type { BBox } from "../config/cities.ts";
import { intersects } from "./release.ts";
import { retryFetch } from "./retry-fetch.ts";

export const PLACE_COLUMNS = [
  "id", "names", "confidence", "websites", "phones", "addresses",
  "operating_status", "basic_category", "taxonomy", "sources", "bbox", "brand",
];

export type Stats = { bytesFetched: number; rowGroupsRead: number; rowGroupsTotal: number };

function countingBuffer(inner: AsyncBuffer, stats: Stats): AsyncBuffer {
  return {
    byteLength: inner.byteLength,
    async slice(start, end) {
      const buf = await inner.slice(start, end);
      stats.bytesFetched += buf.byteLength;
      return buf;
    },
  };
}

function rowGroupBBox(rg: any): BBox | null {
  const get = (name: string, which: "min_value" | "max_value") => {
    const col = rg.columns.find((c: any) => c.meta_data?.path_in_schema.join(".") === name);
    const v = col?.meta_data?.statistics?.[which];
    return typeof v === "number" ? v : null;
  };
  const xmin = get("bbox.xmin", "min_value"), xmax = get("bbox.xmax", "max_value");
  const ymin = get("bbox.ymin", "min_value"), ymax = get("bbox.ymax", "max_value");
  if ([xmin, xmax, ymin, ymax].some((v) => v === null)) return null;
  return { xmin: xmin!, xmax: xmax!, ymin: ymin!, ymax: ymax! };
}

export async function* streamPlaces(url: string, bbox: BBox, stats: Stats, columns: string[] = PLACE_COLUMNS) {
  const file = countingBuffer(await asyncBufferFromUrl({ url, fetch: retryFetch }), stats);
  const metadata = await parquetMetadataAsync(file);
  stats.rowGroupsTotal += metadata.row_groups.length;

  let rowStart = 0;
  for (const rg of metadata.row_groups) {
    const n = Number(rg.num_rows);
    const rgBox = rowGroupBBox(rg);
    if (!rgBox || intersects(rgBox, bbox)) {
      stats.rowGroupsRead++;
      const rows = (await parquetReadObjects({
        file, metadata, compressors, columns, rowStart, rowEnd: rowStart + n,
      })) as any[];
      for (const r of rows) {
        const b = r.bbox;
        if (b && b.xmin >= bbox.xmin && b.xmax <= bbox.xmax && b.ymin >= bbox.ymin && b.ymax <= bbox.ymax) yield r;
      }
    }
    rowStart += n;
  }
}
