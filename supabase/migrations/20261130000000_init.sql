-- LocalScout initial schema
-- Separation: raw source records -> normalized businesses -> calculated analysis results.

create extension if not exists postgis;
create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------------
-- Configuration
-- ---------------------------------------------------------------------------

create table cities (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  slug             text not null unique,
  state            text,
  country          text not null default 'IN',
  bbox             geometry(Polygon, 4326) not null,
  centre           geography(Point, 4326) not null,
  coverage_status  text not null default 'pending'
                   check (coverage_status in ('pending', 'limited', 'partial', 'good')),
  last_data_refresh timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- The 9 user-facing business categories.
create table business_categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text not null unique,
  description text,
  is_enabled  boolean not null default true,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);

-- Fine-grained internal taxonomy every imported place is normalized into
-- (e.g. 'supermarket', 'pharmacy', 'school'). Relationships and source mappings
-- both point here, so analysis logic never depends on a source's raw labels.
create table place_types (
  slug        text primary key,
  name        text not null,
  "group"     text not null,           -- 'retail', 'food', 'health', 'education', 'demand', ...
  created_at  timestamptz not null default now()
);

-- Source category label -> internal place type (configurable mapping layer).
create table source_category_map (
  id               uuid primary key default gen_random_uuid(),
  source_name      text not null,      -- 'overture', 'osm'
  source_category  text not null,      -- e.g. Overture 'pharmacy', OSM 'amenity=pharmacy'
  place_type       text not null references place_types(slug) on update cascade,
  created_at       timestamptz not null default now(),
  unique (source_name, source_category)
);

-- Drives category-specific analysis.
create table category_relationships (
  id                    uuid primary key default gen_random_uuid(),
  business_category_id  uuid not null references business_categories(id) on delete cascade,
  related_place_type    text not null references place_types(slug) on update cascade,
  relationship_type     text not null
                        check (relationship_type in ('direct', 'indirect', 'complementary', 'demand_indicator')),
  created_at            timestamptz not null default now(),
  unique (business_category_id, related_place_type)
);

-- ---------------------------------------------------------------------------
-- Imported data
-- ---------------------------------------------------------------------------

create table dataset_imports (
  id              uuid primary key default gen_random_uuid(),
  source_name     text not null,
  dataset_release text not null,
  city_id         uuid references cities(id) on delete set null,
  status          text not null default 'running' check (status in ('running', 'completed', 'failed')),
  records_read    int,
  records_imported int,
  records_merged  int,
  error           text,
  started_at      timestamptz not null default now(),
  finished_at     timestamptz
);

create table businesses (
  id                  uuid primary key default gen_random_uuid(),
  city_id             uuid not null references cities(id) on delete cascade,
  name                text not null,
  normalized_name     text not null,
  place_type          text not null references place_types(slug) on update cascade,
  raw_categories      text[] not null default '{}',
  location            geography(Point, 4326) not null,
  address             text,
  locality            text,
  website             text,
  phone               text,
  confidence          real,
  verification_status text not null default 'unverified',
  last_seen_at        timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index businesses_location_gix on businesses using gist (location);
create index businesses_city_type_idx on businesses (city_id, place_type);
create index businesses_name_trgm_idx on businesses using gin (normalized_name gin_trgm_ops);

create table source_records (
  id                uuid primary key default gen_random_uuid(),
  business_id       uuid not null references businesses(id) on delete cascade,
  source_name       text not null,
  source_record_id  text not null,
  dataset_release   text not null,
  raw_data          jsonb,             -- trimmed: only fields we use, to fit free-tier storage
  source_url        text,
  source_updated_at timestamptz,
  imported_at       timestamptz not null default now(),
  licence_metadata  jsonb,
  unique (source_name, source_record_id)
);

create index source_records_business_idx on source_records (business_id);

-- Searchable localities/neighbourhoods (from OSM / Overture divisions), avoids public Nominatim.
create table localities (
  id          uuid primary key default gen_random_uuid(),
  city_id     uuid not null references cities(id) on delete cascade,
  name        text not null,
  kind        text,                    -- 'neighbourhood', 'suburb', 'locality', ...
  location    geography(Point, 4326) not null,
  source_name text not null,
  source_record_id text,
  unique (source_name, source_record_id)
);

create index localities_name_trgm_idx on localities using gin (name gin_trgm_ops);
create index localities_city_idx on localities (city_id);

create table coverage_stats (
  id                        uuid primary key default gen_random_uuid(),
  city_id                   uuid not null references cities(id) on delete cascade,
  business_category_id      uuid references business_categories(id) on delete cascade,
  place_type                text references place_types(slug) on update cascade,
  area_identifier           text not null default 'city',
  total_records             int not null default 0,
  valid_records             int not null default 0,
  duplicate_records         int not null default 0,
  records_with_coordinates  int not null default 0,
  coverage_status           text not null default 'pending',
  dataset_release           text,
  last_checked_at           timestamptz not null default now()
);

create index coverage_stats_city_idx on coverage_stats (city_id, business_category_id);

-- ---------------------------------------------------------------------------
-- Analysis results
-- ---------------------------------------------------------------------------

create table analyses (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid,          -- nullable until auth exists
  city_id               uuid not null references cities(id),
  business_category_id  uuid not null references business_categories(id),
  centre_point          geography(Point, 4326) not null,
  radius_metres         int not null check (radius_metres in (500, 1000, 2000)),
  parameters            jsonb not null default '{}',
  status                text not null default 'pending'
                        check (status in ('pending', 'processing', 'completed', 'failed')),
  error                 text,
  created_at            timestamptz not null default now(),
  completed_at          timestamptz
);

create table analysis_metrics (
  id            uuid primary key default gen_random_uuid(),
  analysis_id   uuid not null references analyses(id) on delete cascade,
  metric_name   text not null,
  metric_value  double precision,
  metadata      jsonb not null default '{}',
  created_at    timestamptz not null default now()
);

create index analysis_metrics_analysis_idx on analysis_metrics (analysis_id);

create table analysis_insights (
  id                    uuid primary key default gen_random_uuid(),
  analysis_id           uuid not null references analyses(id) on delete cascade,
  title                 text not null,
  description           text not null,
  insight_type          text not null,
  evidence_status       text not null check (evidence_status in ('observed_fact', 'inferred_pattern', 'hypothesis')),
  confidence            text,
  supporting_metrics    jsonb not null default '{}',
  supporting_source_ids uuid[] not null default '{}',
  limitations           text,
  created_at            timestamptz not null default now()
);

create index analysis_insights_analysis_idx on analysis_insights (analysis_id);

create table neighbourhood_comparisons (
  id                    uuid primary key default gen_random_uuid(),
  analysis_group_id     uuid not null,
  city_id               uuid not null references cities(id),
  business_category_id  uuid not null references business_categories(id),
  location_parameters   jsonb not null,
  comparison_metrics    jsonb not null default '{}',
  created_at            timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Spatial query: businesses around a point, classified for a category.
-- ---------------------------------------------------------------------------

create or replace function businesses_within_radius(
  p_lat double precision,
  p_lng double precision,
  p_radius_m int,
  p_category_slug text,
  p_include_unrelated boolean default false
)
returns table (
  id uuid,
  name text,
  place_type text,
  relationship_type text,
  distance_m double precision,
  lat double precision,
  lng double precision,
  address text,
  locality text,
  website text,
  phone text,
  confidence real
)
language sql stable
as $$
  with centre as (
    select st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography as g
  ),
  rel as (
    select cr.related_place_type, cr.relationship_type
    from category_relationships cr
    join business_categories bc on bc.id = cr.business_category_id
    where bc.slug = p_category_slug
  )
  select
    b.id, b.name, b.place_type,
    coalesce(rel.relationship_type, 'other') as relationship_type,
    st_distance(b.location, centre.g) as distance_m,
    st_y(b.location::geometry) as lat,
    st_x(b.location::geometry) as lng,
    b.address, b.locality, b.website, b.phone, b.confidence
  from businesses b
  cross join centre
  left join rel on rel.related_place_type = b.place_type
  where st_dwithin(b.location, centre.g, p_radius_m)
    and (p_include_unrelated or rel.relationship_type is not null)
  order by distance_m;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security: public read on config + businesses; writes only via service role.
-- ---------------------------------------------------------------------------

alter table cities enable row level security;
alter table business_categories enable row level security;
alter table place_types enable row level security;
alter table source_category_map enable row level security;
alter table category_relationships enable row level security;
alter table businesses enable row level security;
alter table source_records enable row level security;
alter table localities enable row level security;
alter table coverage_stats enable row level security;
alter table dataset_imports enable row level security;
alter table analyses enable row level security;
alter table analysis_metrics enable row level security;
alter table analysis_insights enable row level security;
alter table neighbourhood_comparisons enable row level security;

create policy "public read" on cities for select using (true);
create policy "public read" on business_categories for select using (is_enabled);
create policy "public read" on place_types for select using (true);
create policy "public read" on category_relationships for select using (true);
create policy "public read" on businesses for select using (true);
create policy "public read" on localities for select using (true);
create policy "public read" on coverage_stats for select using (true);
