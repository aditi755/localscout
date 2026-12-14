// Compute per-city baselines used by insights.  Usage: npm run baselines -- pune
// For N sampled business locations (seeded, reproducible), count each category's related
// businesses within 500/1000/2000 m, then store percentiles. "Typical" therefore means
// "typical around places where mapped businesses exist in this city".
import { getCity } from "./config/cities.ts";
import { sql } from "./db/sql.ts";
import { metresBetween } from "./normalize.ts";

const SAMPLES = 400;
const RADII = [500, 1000, 2000] as const;
const CELL = 0.005; // degrees (~550 m)
const REL_TYPES = ["direct", "indirect", "complementary", "demand_indicator"] as const;

const slug = process.argv[2];
if (!slug) throw new Error("Usage: npm run baselines -- <city-slug>");
const city = await getCity(slug);

const pts = await sql<{ t: string; sc: string | null; lat: number; lng: number }[]>`
  select place_type t, case when place_type = coalesce(source_place_type, place_type) then raw_categories[1] end sc, st_y(location::geometry) lat, st_x(location::geometry) lng from businesses where city_id = ${city.id}`;
const audiences = await sql<{ slug: string; place_types: string[] }[]>`select slug, place_types from audience_groups where cardinality(place_types) > 0`;
if (pts.length < 100) throw new Error(`Only ${pts.length} businesses in ${slug}; import first`);
const rels = await sql<{ id: string; slug: string; place_type: string; rel: string }[]>`
  select bc.id, bc.slug, cr.related_place_type place_type, cr.relationship_type rel
  from category_relationships cr join business_categories bc on bc.id = cr.business_category_id`;
const [{ release } = { release: null }] = await sql`
  select dataset_release release from dataset_imports where city_id = ${city.id} and source_name = 'overture' and status = 'completed'
  order by finished_at desc limit 1`;

// Spatial grid
const grid = new Map<string, number[]>();
const key = (y: number, x: number) => `${y}:${x}`;
pts.forEach((p, i) => {
  const k = key(Math.floor(p.lat / CELL), Math.floor(p.lng / CELL));
  (grid.get(k) ?? grid.set(k, []).get(k)!).push(i);
});

// Seeded PRNG (mulberry32) so baselines are reproducible
let seed = [...slug].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const rand = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const samples = Array.from({ length: Math.min(SAMPLES, pts.length) }, () => pts[Math.floor(rand() * pts.length)]);
// counts[radius][sampleIdx] = Map<place_type, n>
const counts = RADII.map(() => samples.map(() => new Map<string, number>()));
const span = Math.ceil(2000 / 111_000 / CELL) + 1;

samples.forEach((s, si) => {
  const cy = Math.floor(s.lat / CELL), cx = Math.floor(s.lng / CELL);
  for (let dy = -span; dy <= span; dy++)
    for (let dx = -span - 1; dx <= span + 1; dx++)
      for (const i of grid.get(key(cy + dy, cx + dx)) ?? []) {
        const p = pts[i];
        const d = metresBetween(s.lat, s.lng, p.lat, p.lng);
        RADII.forEach((r, ri) => { if (d <= r) counts[ri][si].set(p.t, (counts[ri][si].get(p.t) ?? 0) + 1); });
      }
});

const pct = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))];
const categories = [...new Map(rels.map((r) => [r.id, r.slug])).entries()];
const rows: Record<string, unknown>[] = [];
for (const [catId] of categories) {
  for (const rel of REL_TYPES) {
    const types = rels.filter((r) => r.id === catId && r.rel === rel).map((r) => r.place_type);
    if (!types.length) continue;
    RADII.forEach((radius, ri) => {
      const vals = counts[ri].map((m) => types.reduce((a, t) => a + (m.get(t) ?? 0), 0)).sort((a, b) => a - b);
      rows.push({
        city_id: city.id, business_category_id: catId, radius_m: radius, relationship_type: rel,
        p25: pct(vals, 0.25), p50: pct(vals, 0.5), p75: pct(vals, 0.75), p90: pct(vals, 0.9),
        mean: vals.reduce((a, b) => a + b, 0) / vals.length, sample_size: vals.length, dataset_release: release,
      });
    });
  }
}

// ---- residents (modelled population) around the same sample points -------------
const cells = await sql<{ lat: number; lng: number; pop: number }[]>`
  select st_y(location::geometry) lat, st_x(location::geometry) lng, population pop from population_cells where city_id = ${city.id}`;
const areaRows: Record<string, unknown>[] = [];
if (cells.length) {
  const cgrid = new Map<string, number[]>();
  cells.forEach((c, i) => {
    const k = key(Math.floor(c.lat / CELL), Math.floor(c.lng / CELL));
    (cgrid.get(k) ?? cgrid.set(k, []).get(k)!).push(i);
  });
  const residents = RADII.map(() => samples.map(() => 0));
  samples.forEach((s, si) => {
    const cy = Math.floor(s.lat / CELL), cx = Math.floor(s.lng / CELL);
    for (let dy = -span; dy <= span; dy++)
      for (let dx = -span - 1; dx <= span + 1; dx++)
        for (const i of cgrid.get(key(cy + dy, cx + dx)) ?? []) {
          const d = metresBetween(s.lat, s.lng, cells[i].lat, cells[i].lng);
          RADII.forEach((r, ri) => { if (d <= r) residents[ri][si] += cells[i].pop; });
        }
  });
  RADII.forEach((radius, ri) => {
    const vals = residents[ri].map(Math.round).sort((a, b) => a - b);
    areaRows.push({
      city_id: city.id, radius_m: radius, metric: "residents_estimate",
      p25: pct(vals, 0.25), p50: pct(vals, 0.5), p75: pct(vals, 0.75), p90: pct(vals, 0.9),
      mean: vals.reduce((a, b) => a + b, 0) / vals.length, sample_size: vals.length,
    });
  });
}

// ---- audience groups (students / workers / visitors) around the same sample points -------
for (const a of audiences) {
  RADII.forEach((radius, ri) => {
    const vals = counts[ri].map((m) => a.place_types.reduce((s, t) => s + (m.get(t) ?? 0), 0)).sort((x, y) => x - y);
    areaRows.push({
      city_id: city.id, radius_m: radius, metric: `audience:${a.slug}`,
      p25: pct(vals, 0.25), p50: pct(vals, 0.5), p75: pct(vals, 0.75), p90: pct(vals, 0.9),
      mean: vals.reduce((x, y) => x + y, 0) / vals.length, sample_size: vals.length,
    });
  });
}

// ---- format shares: city-wide mix of detailed source categories among competitors ---------
const formatRows: Record<string, unknown>[] = [];
const normRows: Record<string, unknown>[] = [];
const residentsTotal = cells.reduce((a, c) => a + c.pop, 0);
for (const [catId] of categories) {
  const competitorTypes = new Set(rels.filter((r) => r.id === catId && (r.rel === "direct" || r.rel === "indirect")).map((r) => r.place_type));
  const directTypes = new Set(rels.filter((r) => r.id === catId && r.rel === "direct").map((r) => r.place_type));
  const byFormat = new Map<string, number>();
  let total = 0, direct = 0;
  for (const p of pts) {
    if (directTypes.has(p.t)) direct++;
    if (!competitorTypes.has(p.t)) continue;
    total++;
    const f = p.sc ?? p.t;
    byFormat.set(f, (byFormat.get(f) ?? 0) + 1);
  }
  for (const [source_category, n] of byFormat) {
    formatRows.push({ city_id: city.id, business_category_id: catId, source_category, n, share: n / total });
  }
  normRows.push({
    city_id: city.id, business_category_id: catId, direct_count: direct,
    residents_total: cells.length ? Math.round(residentsTotal) : null,
    residents_per_direct: cells.length && direct ? Math.round(residentsTotal / direct) : null,
  });
}

// ---- resident age shares (2026), building character, premium brands ---------------------
// Same sample points. Like area_snapshot: building cells (~450 m) use at least 700 m,
// age cells (~1 km) at least 1 km.
const prof = await sql<{ lat: number; lng: number; built: number; low: number; high: number; hsum: number }[]>`
  select st_y(location::geometry) lat, st_x(location::geometry) lng,
         coalesce(built_subcells, 0) built, coalesce(low_rise, 0) low, coalesce(high_rise, 0) high, coalesce(height_sum, 0) hsum
  from area_profile_cells where city_id = ${city.id}`;
const AGE_GROUPS = ["children_0_14", "youth_15_24", "young_adults_25_34", "adults_35_59", "elderly_60p", "women_15_59"] as const;
const ageCells = await sql<({ lat: number; lng: number; total: number } & Record<(typeof AGE_GROUPS)[number], number>)[]>`
  select st_y(location::geometry) lat, st_x(location::geometry) lng, total,
         children_0_14, youth_15_24, young_adults_25_34, adults_35_59, elderly_60p, women_15_59
  from age_cells where city_id = ${city.id}`;
const premium = await sql<{ lat: number; lng: number }[]>`
  select st_y(b.location::geometry) lat, st_x(b.location::geometry) lng
  from businesses b join premium_brands pb on b.normalized_name like pb.name_prefix || '%'
  where b.city_id = ${city.id}`;
const pushBaseline = (metric: string, radius: number, raw: number[]) => {
  const vals = raw.filter((v) => Number.isFinite(v)).sort((x, y) => x - y);
  if (vals.length < 50) return;
  areaRows.push({
    city_id: city.id, radius_m: radius, metric,
    p25: pct(vals, 0.25), p50: pct(vals, 0.5), p75: pct(vals, 0.75), p90: pct(vals, 0.9),
    mean: vals.reduce((x, y) => x + y, 0) / vals.length, sample_size: vals.length,
  });
};
const gridOf = <T extends { lat: number; lng: number }>(items: T[]) => {
  const g = new Map<string, number[]>();
  items.forEach((c, i) => {
    const k = key(Math.floor(c.lat / CELL), Math.floor(c.lng / CELL));
    (g.get(k) ?? g.set(k, []).get(k)!).push(i);
  });
  return g;
};
const near = <T extends { lat: number; lng: number }>(items: T[], g: Map<string, number[]>, s: { lat: number; lng: number }, r: number) => {
  const out: T[] = [];
  const cy = Math.floor(s.lat / CELL), cx = Math.floor(s.lng / CELL);
  for (let dy = -span; dy <= span; dy++)
    for (let dx = -span - 1; dx <= span + 1; dx++)
      for (const i of g.get(key(cy + dy, cx + dx)) ?? []) if (metresBetween(s.lat, s.lng, items[i].lat, items[i].lng) <= r) out.push(items[i]);
  return out;
};
if (prof.length) {
  const pg = gridOf(prof);
  for (const radius of RADII) {
    const lowShare: number[] = [], highShare: number[] = [], avgHeight: number[] = [];
    for (const s of samples) {
      const cs = near(prof, pg, s, Math.max(radius, 700));
      const built = cs.reduce((a, c) => a + c.built, 0);
      if (built >= 5) {
        lowShare.push(cs.reduce((a, c) => a + c.low, 0) / built);
        highShare.push(cs.reduce((a, c) => a + c.high, 0) / built);
        avgHeight.push(cs.reduce((a, c) => a + c.hsum, 0) / built);
      }
    }
    pushBaseline("built:low_rise_share", radius, lowShare);
    pushBaseline("built:high_rise_share", radius, highShare);
    pushBaseline("built:avg_height", radius, avgHeight);
  }
}
if (ageCells.length) {
  const ag = gridOf(ageCells);
  for (const radius of RADII) {
    const shares = Object.fromEntries(AGE_GROUPS.map((g) => [g, [] as number[]]));
    for (const s of samples) {
      const cs = near(ageCells, ag, s, Math.max(radius, 1000));
      const total = cs.reduce((a, c) => a + c.total, 0);
      if (total < 100) continue;
      for (const g of AGE_GROUPS) shares[g].push(cs.reduce((a, c) => a + c[g], 0) / total);
    }
    for (const [g, vals] of Object.entries(shares)) pushBaseline(`share:${g}`, radius, vals);
  }
}
{
  const bg = gridOf(premium);
  for (const radius of RADII) pushBaseline("premium_brands", radius, samples.map((s) => near(premium, bg, s, radius).length));
}

await sql.begin(async (tx) => {
  await tx`delete from category_baselines where city_id = ${city.id}`;
  await tx`insert into category_baselines ${tx(rows)}`;
  await tx`delete from area_baselines where city_id = ${city.id}`;
  if (areaRows.length) await tx`insert into area_baselines ${tx(areaRows)}`;
  await tx`delete from category_format_shares where city_id = ${city.id}`;
  for (let i = 0; i < formatRows.length; i += 2000) await tx`insert into category_format_shares ${tx(formatRows.slice(i, i + 2000))}`;
  await tx`delete from category_city_norms where city_id = ${city.id}`;
  await tx`insert into category_city_norms ${tx(normRows)}`;
});
console.log(`  + ${formatRows.length} format shares, ${normRows.length} city norms, ${audiences.length * RADII.length} audience baselines`);
console.log(`${city.name}: ${rows.length} category + ${areaRows.length} area baseline rows from ${samples.length} samples over ${pts.length.toLocaleString()} businesses, ${cells.length.toLocaleString()} population cells`);
await sql.end();
