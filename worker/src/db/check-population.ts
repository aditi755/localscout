// Spot-check modelled residents around given places. Usage: npx tsx src/db/check-population.ts [radius]
import { sql } from "./sql.ts";
const radius = Number(process.argv[2] ?? 1000);
const pts: [string, number, number][] = [
  ["Pune: Kothrud", 18.5074, 73.8077], ["Pune: Kasba Peth", 18.5196, 73.8553], ["Pune: Hinjewadi Ph1", 18.5913, 73.7389], ["Pune: Wakad", 18.5987, 73.7688], ["Pune: Baner", 18.559, 73.7868],
  ["Blr: Koramangala", 12.9352, 77.6245], ["Blr: Whitefield test pt", 12.9698, 77.75], ["Blr: Prestige Shantiniketan", 12.9915, 77.7286],
  ["Blr: Brookefield", 12.9667, 77.7177], ["Blr: Marathahalli", 12.9569, 77.7011], ["Blr: HSR Layout", 12.9116, 77.6474], ["Blr: Electronic City Ph1", 12.8452, 77.6602],
  ["Delhi: Saket", 28.5245, 77.2066], ["Delhi: Dwarka Sec 10", 28.5813, 77.0594], ["Gurugram: DLF Ph 4", 28.4677, 77.0841], ["Noida: Sec 62", 28.6208, 77.3633],
];
const rows = [];
for (const [place, lat, lng] of pts) {
  const [r] = await sql`select coalesce(round(sum(population)), 0)::int p from population_cells where st_dwithin(location, st_point(${lng}, ${lat}, 4326)::geography, ${radius})`;
  rows.push({ place, [`residents_${radius}m`]: r.p, per_km2: Math.round(r.p / (Math.PI * (radius / 1000) ** 2)) });
}
console.table(rows);
await sql.end();
