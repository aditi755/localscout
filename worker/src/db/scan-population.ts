// Population density along a line (detects artefacts). Usage: npx tsx src/db/scan-population.ts lat lng0 lng1 [steps]
import { sql } from "./sql.ts";
const [lat, lng0, lng1] = process.argv.slice(2, 5).map(Number);
const steps = Number(process.argv[5] ?? 14);
for (let i = 0; i <= steps; i++) {
  const lng = lng0 + ((lng1 - lng0) * i) / steps;
  const [r] = await sql`select coalesce(round(sum(population)), 0)::int p, count(*)::int n from population_cells where st_dwithin(location, st_point(${lng}, ${lat}, 4326)::geography, 500)`;
  const perKm2 = Math.round(r.p / (Math.PI * 0.25));
  console.log(`${lng.toFixed(3)}  ${String(perKm2).padStart(6)}/km²  ${"#".repeat(Math.min(80, Math.round(perKm2 / 1000)))}  (${r.n} cells)`);
}
await sql.end();
