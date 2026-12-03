// PRD milestone check: PostGIS radius query -> JSON.
import { sql } from "./sql.ts";
const [lat, lng, radius, cat] = [Number(process.argv[2] ?? 18.5074), Number(process.argv[3] ?? 73.8077), Number(process.argv[4] ?? 1000), process.argv[5] ?? "pharmacy"];
const t = Date.now();
const rows = await sql`select * from businesses_within_radius(${lat}, ${lng}, ${radius}, ${cat})`;
const ms = Date.now() - t;
const summary: Record<string, number> = {};
for (const r of rows) summary[r.relationship_type] = (summary[r.relationship_type] ?? 0) + 1;
const nearest = rows.find((r) => r.relationship_type === "direct");
console.log(JSON.stringify({
  query: { lat, lng, radius_m: radius, category: cat }, query_ms: ms, total: rows.length, by_relationship: summary,
  nearest_direct_competitor_m: nearest ? Math.round(nearest.distance_m) : null,
  sample: rows.filter((r) => r.relationship_type === "direct").slice(0, 5).map((r) => ({
    name: r.name, type: r.place_type, distance_m: Math.round(r.distance_m), locality: r.locality, phone: r.phone })),
}, null, 2));
await sql.end();
