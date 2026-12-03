-- "Where should I look?": one row per city + business category, computed by the worker (npm run areas).
-- Stored as compact JSON (under 2 MB for all cities) rather than a row per square.
create table area_grids (
  city_id               uuid not null references cities(id) on delete cascade,
  business_category_id  uuid not null references business_categories(id) on delete cascade,
  radius_m              int not null,
  basis                 text not null check (basis in ('residents', 'places')), -- what "people" is measured by
  basis_audiences       text[] not null default '{}',                           -- audience_groups used when basis = 'places'
  grid                  jsonb not null,  -- { lat0, lng0, dlat, dlng }: south-west corner and square size in degrees
  cells                 jsonb not null,  -- [[row, column, level]]: 0 = not enough data, 1 (fewest) to 4 (most) people per shop
  picks                 jsonb not null,  -- up to 5 areas worth a look, with the numbers behind them
  computed_at           timestamptz not null default now(),
  primary key (city_id, business_category_id)
);
alter table area_grids enable row level security;
create policy "public read" on area_grids for select using (true);
