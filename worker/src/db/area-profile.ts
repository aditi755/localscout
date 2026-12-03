// Quick area profile for a place name (exploration helper). Usage: npx tsx src/db/area-profile.ts delhi-ncr "Punjabi Bagh" 1000
import { sql } from "./sql.ts";
const [city, q, r] = [process.argv[2], process.argv[3], Number(process.argv[4] ?? 1000)];
const [loc] = await sql`select * from search_locations(${city}, ${q}, 5) order by score desc limit 1`;
console.log("location:", loc.name, loc.kind, loc.lat.toFixed(4), loc.lng.toFixed(4));
const pt = sql`st_point(${loc.lng}, ${loc.lat}, 4326)::geography`;
const [res] = await sql`select round(sum(population))::int p from population_cells where st_dwithin(location, ${pt}, ${r})`;
console.log("residents (GHS-POP 2025):", res.p);
console.table(await sql`select place_type, count(*)::int n from businesses where st_dwithin(location, ${pt}, ${r}) group by 1 order by 2 desc limit 18`);
console.log("food & drink by detailed source category:");
console.table(await sql`select raw_categories[1] cat, count(*)::int n from businesses
  where st_dwithin(location, ${pt}, ${r}) and place_type in ('cafe','restaurant','bakery','fast_food','tea_shop','dessert_shop')
  group by 1 order by 2 desc limit 15`);
console.log("transit nearby:", (await sql`select count(*)::int n from localities where false`)[0].n);
await sql.end();
