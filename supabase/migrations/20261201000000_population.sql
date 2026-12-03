-- Modelled resident population (Meta / CIESIN High Resolution Settlement Layer), aggregated to ~150 m cells.
create table population_cells (
  id                bigint generated always as identity primary key,
  city_id           uuid not null references cities(id) on delete cascade,
  location          geography(Point, 4326) not null,
  population        real not null,
  dataset_import_id uuid references dataset_imports(id) on delete set null
);
create index population_cells_location_gix on population_cells using gist (location);
create index population_cells_city_idx on population_cells (city_id);
alter table population_cells enable row level security;
create policy "public read" on population_cells for select using (true);

-- Category-independent baselines (e.g. residents within radius) per city.
create table area_baselines (
  city_id      uuid not null references cities(id) on delete cascade,
  radius_m     int not null,
  metric       text not null,
  p25          real not null,
  p50          real not null,
  p75          real not null,
  p90          real not null,
  mean         real not null,
  sample_size  int not null,
  computed_at  timestamptz not null default now(),
  primary key (city_id, radius_m, metric)
);
alter table area_baselines enable row level security;
create policy "public read" on area_baselines for select using (true);

-- area_snapshot now also returns the modelled resident estimate.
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
  )
  select jsonb_build_object(
    'city', (select c.slug from cities c, pt where c.is_enabled and st_contains(c.bbox, pt.geom) limit 1),
    'total_mapped', (select count(*) from businesses b, pt
                     where st_dwithin(b.location, pt.geom::geography, p_radius_m)),
    'residents_estimate', (select round(sum(pc.population)) from population_cells pc, pt
                           where st_dwithin(pc.location, pt.geom::geography, p_radius_m)),
    'businesses', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'place_type', place_type, 'relationship', relationship_type,
        'distance_m', round(distance_m::numeric), 'lat', lat, 'lng', lng,
        'address', address, 'phone', phone, 'website', website
      ) order by distance_m)
      from rows), '[]'::jsonb)
  );
$$;
