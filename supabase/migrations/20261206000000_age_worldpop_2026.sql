-- Age mix: replace Meta HRSL (2011-census age ratios) with WorldPop Global2 R2025A, year 2026
-- (UN-adjusted, 1 km, CC BY 4.0). Building character (GHS-BUILT-H) stays in area_profile_cells.

-- ---------------------------------------------------------------------------
-- ~1 km (30 arc-second) cells, modelled residents by age group for 2026. Use as SHARES.
-- ---------------------------------------------------------------------------
create table age_cells (
  id                  bigint generated always as identity primary key,
  city_id             uuid not null references cities(id) on delete cascade,
  location            geography(Point, 4326) not null,
  total               real not null,
  children_0_14       real not null,
  youth_15_24         real not null,
  young_adults_25_34  real not null,
  adults_35_59        real not null,
  elderly_60p         real not null,
  women_15_59         real not null,
  dataset_import_id   uuid references dataset_imports(id) on delete set null
);
create index age_cells_location_gix on age_cells using gist (location);
create index age_cells_city_idx on age_cells (city_id);
alter table age_cells enable row level security;
create policy "public read" on age_cells for select using (true);

-- Old HRSL age columns and their baselines/import records are no longer used.
alter table area_profile_cells
  drop column pop_total, drop column children_u5, drop column youth_15_24,
  drop column elderly_60p, drop column women;
delete from area_baselines where metric like 'share:%';
delete from dataset_imports where source_name = 'meta-hrsl-age';

-- New age groups per business type.
alter table category_profile_focus drop constraint category_profile_focus_group_slug_check;
delete from category_profile_focus;
alter table category_profile_focus add constraint category_profile_focus_group_slug_check
  check (group_slug in ('children_0_14', 'youth_15_24', 'young_adults_25_34', 'adults_35_59', 'elderly_60p', 'women_15_59'));

insert into category_profile_focus (business_category_id, group_slug)
select bc.id, v.g
from (values
  ('kirana-grocery', 'adults_35_59'), ('kirana-grocery', 'children_0_14'),
  ('stationery-books', 'children_0_14'), ('stationery-books', 'youth_15_24'),
  ('salon-personal-care', 'women_15_59'), ('salon-personal-care', 'young_adults_25_34'),
  ('gym-fitness', 'young_adults_25_34'), ('gym-fitness', 'youth_15_24'),
  ('coaching-tuition', 'children_0_14'), ('coaching-tuition', 'youth_15_24'),
  ('cafe-restaurant', 'youth_15_24'), ('cafe-restaurant', 'young_adults_25_34'),
  ('pharmacy', 'elderly_60p'), ('pharmacy', 'children_0_14'),
  ('clothing-footwear', 'women_15_59'), ('clothing-footwear', 'young_adults_25_34'),
  ('clinic-diagnostic', 'elderly_60p'), ('clinic-diagnostic', 'children_0_14')
) v(cat, g)
join business_categories bc on bc.slug = v.cat;

-- area_snapshot: profile = building character (area_profile_cells, >= 700 m) + 2026 ages (age_cells, >= 1 km).
create or replace function area_snapshot(
  p_lat double precision,
  p_lng double precision,
  p_radius_m int,
  p_category_slug text
)
returns jsonb
language sql stable
as $$
  with pt as (
    select st_setsrid(st_makepoint(p_lng, p_lat), 4326) as geom
  ),
  rows as (
    select * from businesses_within_radius(p_lat, p_lng, p_radius_m, p_category_slug, false)
  ),
  audience_types as (
    select distinct unnest(place_types) as place_type from audience_groups
  ),
  built as (
    select sum(built_subcells) built, sum(height_sum) height_sum, count(*) cells
    from area_profile_cells c, pt
    where st_dwithin(c.location, pt.geom::geography, greatest(p_radius_m, 700))
  ),
  -- age cells are ~1 km; use at least 1 km so every point gets a few cells
  ages as (
    select sum(total) total, sum(children_0_14) children_0_14, sum(youth_15_24) youth_15_24,
           sum(young_adults_25_34) young_adults_25_34, sum(adults_35_59) adults_35_59,
           sum(elderly_60p) elderly_60p, sum(women_15_59) women_15_59, count(*) cells
    from age_cells c, pt
    where st_dwithin(c.location, pt.geom::geography, greatest(p_radius_m, 1000))
  )
  select jsonb_build_object(
    'city', (select c.slug from cities c, pt where c.is_enabled and st_contains(c.bbox, pt.geom) limit 1),
    'total_mapped', (select count(*) from businesses b, pt
                     where st_dwithin(b.location, pt.geom::geography, p_radius_m)),
    'residents_estimate', (select round(sum(pc.population)) from population_cells pc, pt
                           where st_dwithin(pc.location, pt.geom::geography, p_radius_m)),
    'context_counts', coalesce((
      select jsonb_object_agg(place_type, n) from (
        select b.place_type, count(*) as n
        from businesses b, pt
        where st_dwithin(b.location, pt.geom::geography, p_radius_m)
          and b.place_type in (select place_type from audience_types)
        group by b.place_type
      ) t), '{}'::jsonb),
    'profile', (select to_jsonb(built) from built),
    'ages', (select to_jsonb(ages) from ages),
    'premium_brands', coalesce((
      select jsonb_agg(jsonb_build_object('name', display_name, 'segment', segment, 'count', n))
      from premium_brands_near(p_lat, p_lng, p_radius_m)), '[]'::jsonb),
    'businesses', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'place_type', place_type, 'relationship', relationship_type,
        'distance_m', round(distance_m::numeric), 'lat', lat, 'lng', lng,
        'address', address, 'phone', phone, 'website', website,
        'source_category', source_category, 'brand', brand, 'chain_key', chain_key
      ) order by distance_m)
      from rows), '[]'::jsonb)
  );
$$;
