-- Area profile features: format mix, chains, audiences ("who's around"), people per shop.

-- ---------------------------------------------------------------------------
-- Brands / chains
-- ---------------------------------------------------------------------------
alter table businesses add column brand_name text;
alter table businesses add column brand_wikidata text;
alter table businesses add column chain_key text;   -- set by worker detect-chains (null = independent / unknown)

create table chains (
  chain_key     text primary key,                    -- normalized name prefix, e.g. 'apollo pharmacy'
  display_name  text not null,
  place_group   text not null,
  locations     int not null,
  cities        int not null,
  source        text not null check (source in ('overture_brand', 'name_frequency')),
  is_excluded   boolean not null default false,        -- set true to reject a false positive
  updated_at    timestamptz not null default now()
);
alter table chains enable row level security;
create policy "public read" on chains for select using (true);
create index businesses_chain_idx on businesses (chain_key) where chain_key is not null;

-- ---------------------------------------------------------------------------
-- Format mix: city-wide share of each detailed source category, per business category
-- (direct + indirect competitors). Computed by the worker baselines script.
-- ---------------------------------------------------------------------------
create table category_format_shares (
  city_id               uuid not null references cities(id) on delete cascade,
  business_category_id  uuid not null references business_categories(id) on delete cascade,
  source_category       text not null,
  n                     int not null,
  share                 real not null,
  primary key (city_id, business_category_id, source_category)
);
alter table category_format_shares enable row level security;
create policy "public read" on category_format_shares for select using (true);

-- ---------------------------------------------------------------------------
-- Audiences ("who's around"): groups of place types, and which matter per category.
-- Residents come from the population grid (place_types empty).
-- ---------------------------------------------------------------------------
create table audience_groups (
  slug        text primary key,
  name        text not null,
  description text not null,
  place_types text[] not null default '{}',
  sort_order  int not null default 0
);
alter table audience_groups enable row level security;
create policy "public read" on audience_groups for select using (true);

insert into audience_groups (slug, name, description, place_types, sort_order) values
  ('residents',  'Residents',          'People living nearby (modelled population estimate).', '{}', 1),
  ('students',   'Students',           'Schools, colleges, coaching centres, libraries and hostels nearby.', '{school,college,coaching_centre,library,hostel}', 2),
  ('workers',    'Office workers',     'Offices and coworking spaces nearby (daytime crowd).', '{office,coworking}', 3),
  ('visitors',   'Visitors & patients','Places that draw visitors: hospitals, shopping centres, entertainment venues.', '{hospital,shopping_centre,entertainment}', 4);

create table category_audiences (
  business_category_id  uuid not null references business_categories(id) on delete cascade,
  audience_slug         text not null references audience_groups(slug) on update cascade,
  relevance             text not null check (relevance in ('primary', 'secondary')),
  primary key (business_category_id, audience_slug)
);
alter table category_audiences enable row level security;
create policy "public read" on category_audiences for select using (true);

insert into category_audiences (business_category_id, audience_slug, relevance)
select bc.id, v.aud, v.rel
from (values
  ('kirana-grocery',      'residents', 'primary'),   ('kirana-grocery',      'workers',  'secondary'),
  ('stationery-books',    'students',  'primary'),   ('stationery-books',    'workers',  'secondary'), ('stationery-books', 'residents', 'secondary'),
  ('salon-personal-care', 'residents', 'primary'),   ('salon-personal-care', 'workers',  'secondary'),
  ('gym-fitness',         'residents', 'primary'),   ('gym-fitness',         'workers',  'secondary'), ('gym-fitness', 'students', 'secondary'),
  ('coaching-tuition',    'students',  'primary'),   ('coaching-tuition',    'residents','primary'),
  ('cafe-restaurant',     'workers',   'primary'),   ('cafe-restaurant',     'students', 'primary'),   ('cafe-restaurant', 'residents', 'secondary'), ('cafe-restaurant', 'visitors', 'secondary'),
  ('pharmacy',            'residents', 'primary'),   ('pharmacy',            'visitors', 'primary'),
  ('clothing-footwear',   'residents', 'primary'),   ('clothing-footwear',   'visitors', 'secondary'),
  ('clinic-diagnostic',   'residents', 'primary'),   ('clinic-diagnostic',   'workers',  'secondary')
) v(cat, aud, rel)
join business_categories bc on bc.slug = v.cat;

-- ---------------------------------------------------------------------------
-- People per shop: city-wide norm (residents in city / direct competitors in city).
-- ---------------------------------------------------------------------------
create table category_city_norms (
  city_id                uuid not null references cities(id) on delete cascade,
  business_category_id   uuid not null references business_categories(id) on delete cascade,
  direct_count           int not null,
  residents_total        real,
  residents_per_direct   real,
  computed_at            timestamptz not null default now(),
  primary key (city_id, business_category_id)
);
alter table category_city_norms enable row level security;
create policy "public read" on category_city_norms for select using (true);

-- ---------------------------------------------------------------------------
-- Spatial query: also return detailed source category, brand and chain per business.
-- ---------------------------------------------------------------------------
drop function businesses_within_radius(double precision, double precision, int, text, boolean);
create function businesses_within_radius(
  p_lat double precision,
  p_lng double precision,
  p_radius_m int,
  p_category_slug text,
  p_include_unrelated boolean default false
)
returns table (
  id uuid, name text, place_type text, relationship_type text, distance_m double precision,
  lat double precision, lng double precision, address text, locality text, website text, phone text,
  confidence real, source_category text, brand text, chain_key text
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
    b.address, b.locality, b.website, b.phone, b.confidence,
    b.raw_categories[1] as source_category,
    coalesce(ch.display_name, b.brand_name) as brand,
    case when ch.is_excluded then null else b.chain_key end as chain_key
  from businesses b
  cross join centre
  left join rel on rel.related_place_type = b.place_type
  left join chains ch on ch.chain_key = b.chain_key
  where st_dwithin(b.location, centre.g, p_radius_m)
    and (p_include_unrelated or rel.relationship_type is not null)
  order by distance_m;
$$;

-- area_snapshot: + context counts for audience place types (independent of category).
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
