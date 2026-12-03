// Dump taxonomy.primary -> count + hierarchy for a city (for building category mappings).
import { getCity } from "./config/cities.ts";
import { sql } from "./db/sql.ts";
import { latestRelease, placeFilesFor } from "./overture/release.ts";
import { streamPlaces, type Stats } from "./overture/stream-places.ts";
const city = await getCity(process.argv[2] ?? "pune");
const release = await latestRelease();
const stats: Stats = { bytesFetched: 0, rowGroupsRead: 0, rowGroupsTotal: 0 };
const m = new Map<string, { n: number; h: string }>();
for (const f of await placeFilesFor(release, city.bbox))
  for await (const p of streamPlaces(f.url, city.bbox, stats)) {
    const k = p.taxonomy?.primary ?? "(none)";
    const e = m.get(k) ?? { n: 0, h: (p.taxonomy?.hierarchy ?? []).join(" > ") };
    e.n++; m.set(k, e);
  }
for (const [k, v] of [...m].sort((a, b) => b[1].n - a[1].n)) console.log(`${v.n}\t${k}\t${v.h}`);
await sql.end();
