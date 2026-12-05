// Spot-check GHS building heights in known places (1 km). Usage: npx tsx src/db/check-heights.ts
import { sql } from "./sql.ts";
const pts: [string, number, number][] = [
  ["Gurugram: DLF Cyber City (towers)", 28.4951, 77.0890], ["Gurugram: Golf Course Rd (high-rise flats)", 28.4520, 77.1010],
  ["Noida: Sec 62 (offices/flats)", 28.6208, 77.3633], ["Delhi: Connaught Place", 28.6315, 77.2167],
  ["Delhi: Punjabi Bagh (kothis)", 28.6714, 77.1407], ["Delhi: Laxmi Nagar (dense low-rise)", 28.6304, 77.2777],
  ["Pune: Kothrud (apartments)", 18.5074, 73.8077], ["Pune: Kasba Peth (old city)", 18.5196, 73.8553],
  ["Pune: Magarpatta (towers)", 18.5157, 73.9272], ["Pune: Koregaon Park (bungalows)", 18.5377, 73.8930],
  ["Blr: Whitefield (apartments)", 12.9698, 77.75], ["Blr: MG Road (offices)", 12.9756, 77.6050],
];
const rows = [];
for (const [place, lat, lng] of pts) {
  const [r] = await sql`select sum(built_subcells)::int built, round((sum(height_sum)/nullif(sum(built_subcells),0))::numeric,1) avg_h,
      round(max(height_sum/nullif(built_subcells,0))::numeric,1) max_cell_avg, sum(low_rise)::int low, sum(mid_rise)::int mid, sum(high_rise)::int high
    from area_profile_cells where st_dwithin(location, st_point(${lng}, ${lat}, 4326)::geography, 1000)`;
  rows.push({ place, ...r });
}
console.table(rows);
const [d] = await sql`select percentile_cont(array[0.1,0.5,0.9,0.99]) within group (order by height_sum/built_subcells) p from area_profile_cells where built_subcells > 0`;
console.log("distribution of per-cell average heights (p10, p50, p90, p99):", d.p);
await sql.end();
