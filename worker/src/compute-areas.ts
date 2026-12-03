// "Where should I look?" grid + 5 suggested areas per city and category.
// Usage: npm run areas -- pune          (writes area_grids)
//        npm run areas -- pune --dry    (prints the suggestions, writes nothing)
//
// For the centre of every ~500 m square, within 1 km:
//   demand    = residents, or (where residents don't matter / aren't reliable) places that bring people
//   shops     = direct competitors
//   per_shop  = demand / (shops + 1)   -> people per shop if you opened one here too
// Squares where too few businesses of ANY kind are mapped are marked "no data", never coloured:
// there, missing shops would look like an opportunity.
import { getCity } from "./config/cities.ts";
import { sql } from "./db/sql.ts";
import { metresBetween } from "./normalize.ts";

const RADIUS = 1000;
const STEP_M = 500;
const MIN_MAPPED = 40;          // businesses of any kind within 1 km
const MIN_MAPPED_RATIO = 0.35;  // mapped businesses per resident, relative to the city's median square
const MIN_RESIDENTS = 1500;     // below this a square is open land: left blank
const PICKS = 5;
const PICK_SPACING_M = 2500;
const CELL = 0.005;
// Single buildings and postal addresses make poor area names; the next nearest locality is used instead.
const NOT_AN_AREA = /[,(]|\b(society|wing|apartments?|flats|towers?|residency|pocket|block|chowk|hostel)\b/i;

const slug = process.argv[2];
const dry = process.argv.includes("--dry");
if (!slug) throw new Error("Usage: npm run areas -- <city-slug> [--dry]");
const city = await getCity(slug);

type Pt = { lat: number; lng: number };
const [{ reliability }] = await sql`select population_reliability reliability from cities where id = ${city.id}`;
const biz = await sql<(Pt & { t: string })[]>`
  select place_type t, st_y(location::geometry) lat, st_x(location::geometry) lng from businesses where city_id = ${city.id}`;
const pop = await sql<(Pt & { pop: number })[]>`
  select population pop, st_y(location::geometry) lat, st_x(location::geometry) lng from population_cells where city_id = ${city.id}`;
const localities = (await sql<(Pt & { name: string; kind: string | null })[]>`
  select name, kind, st_y(location::geometry) lat, st_x(location::geometry) lng from localities where city_id = ${city.id}`).filter((l) => !NOT_AN_AREA.test(l.name) && l.name.length <= 32);
const rels = await sql<{ id: string; slug: string; t: string }[]>`
  select bc.id, bc.slug, cr.related_place_type t from category_relationships cr
  join business_categories bc on bc.id = cr.business_category_id where cr.relationship_type = 'direct'`;
const audiences = await sql<{ id: string; slug: string; relevance: string; place_types: string[] }[]>`
  select ca.business_category_id id, a.slug, ca.relevance, a.place_types
  from category_audiences ca join audience_groups a on a.slug = ca.audience_slug order by a.sort_order`;
const allPlaceGroups = await sql<{ slug: string; place_types: string[] }[]>`
  select slug, place_types from audience_groups where cardinality(place_types) > 0 order by sort_order`;
// The result page's own yardsticks (npm run baselines), so a suggestion never contradicts the page it opens.
const usual = new Map((await sql<{ id: string; p25: number }[]>`
  select business_category_id id, p25 from category_baselines
  where city_id = ${city.id} and radius_m = ${RADIUS} and relationship_type = 'direct'`).map((r) => [r.id, r.p25]));
const usualPeople = new Map((await sql<{ metric: string; p25: number }[]>`
  select metric, p25 from area_baselines where city_id = ${city.id} and radius_m = ${RADIUS}`).map((r) => [r.metric, r.p25]));
const norms = new Map((await sql<{ id: string; n: number | null }[]>`
  select business_category_id id, residents_per_direct n from category_city_norms where city_id = ${city.id}`).map((r) => [r.id, r.n]));
if (!usual.size) throw new Error(`No baselines for ${slug}; run: npm run baselines -- ${slug}`);
if (biz.length < 100) throw new Error(`Only ${biz.length} businesses in ${slug}; import first`);

// ---- spatial index ------------------------------------------------------------------
function index<T extends Pt>(items: readonly T[]) {
  const grid = new Map<string, T[]>();
  for (const p of items) {
    const k = `${Math.floor(p.lat / CELL)}:${Math.floor(p.lng / CELL)}`;
    (grid.get(k) ?? grid.set(k, []).get(k)!).push(p);
  }
  return (c: Pt, radius: number) => {
    const out: T[] = [];
    const span = Math.ceil(radius / 95_000 / CELL) + 1;
    const cy = Math.floor(c.lat / CELL), cx = Math.floor(c.lng / CELL);
    for (let y = cy - span; y <= cy + span; y++)
      for (let x = cx - span; x <= cx + span; x++)
        for (const p of grid.get(`${y}:${x}`) ?? []) if (metresBetween(c.lat, c.lng, p.lat, p.lng) <= radius) out.push(p);
    return out;
  };
}
const bizNear = index(biz), popNear = index(pop);

// ---- squares ------------------------------------------------------------------------
const { xmin, ymin, xmax, ymax } = city.bbox;
const dLat = STEP_M / 111_320;
const dLng = dLat / Math.cos((((ymin + ymax) / 2) * Math.PI) / 180);
type Square = Pt & { y: number; x: number; residents: number; mapped: number; types: Map<string, number>; ok: boolean };
const squares: Square[] = [];
for (let y = 0; ymin + (y + 0.5) * dLat < ymax; y++)
  for (let x = 0; xmin + (x + 0.5) * dLng < xmax; x++) {
    const c = { lat: ymin + (y + 0.5) * dLat, lng: xmin + (x + 0.5) * dLng };
    const near = bizNear(c, RADIUS);
    const residents = popNear(c, RADIUS).reduce((s, p) => s + p.pop, 0);
    if (residents < MIN_RESIDENTS && near.length < MIN_MAPPED) continue;
    const types = new Map<string, number>();
    for (const b of near) types.set(b.t, (types.get(b.t) ?? 0) + 1);
    squares.push({ ...c, y, x, residents, mapped: near.length, types, ok: false });
  }
const quantile = (vals: number[], q: number) => {
  const s = [...vals].sort((a, b) => a - b);
  return s[Math.floor(q * (s.length - 1))] ?? 0;
};
const dense = squares.filter((s) => s.mapped >= MIN_MAPPED && s.residents >= MIN_RESIDENTS);
const typicalRatio = quantile(dense.map((s) => s.mapped / s.residents), 0.5);
for (const s of squares) {
  s.ok = s.mapped >= MIN_MAPPED && (reliability === "low" || s.mapped / Math.max(s.residents, 1) >= MIN_MAPPED_RATIO * typicalRatio);
}
const usable = squares.filter((s) => s.ok);

// ---- per category ---------------------------------------------------------------------
const sum = (s: Square, types: Iterable<string>) => {
  let n = 0;
  for (const t of types) n += s.types.get(t) ?? 0;
  return n;
};
const rows: Record<string, unknown>[] = [];
for (const [catId, catSlug] of new Map(rels.map((r) => [r.id, r.slug]))) {
  const directTypes = new Set(rels.filter((r) => r.id === catId).map((r) => r.t));
  const primary = audiences.filter((a) => a.id === catId && a.relevance === "primary");
  const residentsMatter = primary.some((a) => a.slug === "residents");
  const useResidents = residentsMatter && reliability !== "low";
  // Residents matter but can't be trusted here: fall back to every kind of place that brings people.
  const placeGroups = useResidents ? [] : residentsMatter ? allPlaceGroups : primary;
  // A coaching centre is both a competitor and a "student" place: don't count it as demand for itself.
  const demandTypes = new Set(placeGroups.flatMap((a) => a.place_types).filter((t) => !directTypes.has(t)));

  const vals = usable.map((s) => {
    const shops = sum(s, directTypes);
    const demand = useResidents ? s.residents : sum(s, demandTypes);
    return { s, shops, demand, perShop: demand / (shops + 1) };
  });
  const edges = [0.25, 0.5, 0.75].map((q) => quantile(vals.map((v) => v.perShop), q));
  const level = new Map(vals.map((v) => [v.s, 1 + edges.filter((e) => v.perShop > e).length]));

  // Suggestions: plenty of demand, clearly more people per shop than usual, AND fewer shops of this kind
  // than the number of other businesses there would suggest (so it isn't just thin mapping).
  const minDemand = quantile(vals.map((v) => v.demand), 0.6);
  const minMapped = quantile(usable.map((s) => s.mapped), 0.5);
  const share = vals.reduce((n, v) => n + v.shops, 0) / usable.reduce((n, s) => n + s.mapped, 0);
  const enoughPeople = (s: Square) => primary.every((a) => a.slug === "residents"
    ? reliability === "low" || s.residents >= (usualPeople.get("residents_estimate") ?? 0)
    : sum(s, a.place_types) >= (usualPeople.get(`audience:${a.slug}`) ?? 0));
  const norm = norms.get(catId);
  const fewShops = (v: { s: Square; shops: number }) => v.shops === 0 || v.shops < (usual.get(catId) ?? 0)
    || (useResidents && !!norm && v.shops > 0 && v.s.residents / v.shops >= 1.5 * norm);
  const candidates = vals
    .filter((v) => enoughPeople(v.s) && fewShops(v) && v.demand >= minDemand && v.s.mapped >= minMapped && v.perShop > edges[2] && v.shops < 0.8 * share * v.s.mapped)
    .sort((a, b) => b.perShop - a.perShop);
  const picks: Record<string, unknown>[] = [];
  const chosen: Pt[] = [];
  const names = new Set<string>();
  for (const v of candidates) {
    if (picks.length === PICKS) break;
    if (chosen.some((c) => metresBetween(c.lat, c.lng, v.s.lat, v.s.lng) < PICK_SPACING_M)) continue;
    const near = localities.map((l) => ({ ...l, d: metresBetween(l.lat, l.lng, v.s.lat, v.s.lng) })).sort((a, b) => a.d - b.d)[0];
    if (!near || near.d > 2000 || names.has(near.name)) continue;
    chosen.push(v.s);
    names.add(near.name);
    picks.push({
      name: near.name, lat: +v.s.lat.toFixed(6), lng: +v.s.lng.toFixed(6),
      demand: Math.round(v.demand), shops: v.shops, typical_shops: Math.round(share * v.s.mapped),
      mapped: v.s.mapped, name_m: Math.round(near.d),
    });
  }
  rows.push({
    city_id: city.id, business_category_id: catId, radius_m: RADIUS,
    basis: useResidents ? "residents" : "places", basis_audiences: placeGroups.map((a) => a.slug),
    grid: { lat0: ymin, lng0: xmin, dlat: +dLat.toFixed(8), dlng: +dLng.toFixed(8) },
    cells: squares.map((s) => [s.y, s.x, level.get(s) ?? 0]), picks,
  });
  console.log(`\n${catSlug}  basis=${useResidents ? "residents" : placeGroups.map((a) => a.slug)}  per-shop quartiles=${edges.map((e) => Math.round(e * 10) / 10)}  candidates=${candidates.length}`);
  console.table(picks);
}
console.log(`${city.name}: ${squares.length} squares, ${usable.length} usable, ${squares.length - usable.length} without enough data; ${(JSON.stringify(rows).length / 1e6).toFixed(2)} MB of JSON`);

if (dry) console.log("--dry: nothing written");
else {
  await sql.begin(async (tx) => {
    await tx`delete from area_grids where city_id = ${city.id}`;
    for (const r of rows) {
      await tx`insert into area_grids ${tx({ ...r, grid: tx.json(r.grid as never), cells: tx.json(r.cells as never), picks: tx.json(r.picks as never) } as never)}`;
    }
  });
  console.log("Saved to area_grids");
}
await sql.end();
