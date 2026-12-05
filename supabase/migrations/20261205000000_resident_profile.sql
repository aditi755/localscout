-- "Who the residents are": age mix (Meta HRSL age layers), neighbourhood character
-- (GHS building height), and a premium-brand signal (from existing brand/chain data).

-- ---------------------------------------------------------------------------
-- ~450 m (15 arc-second) cells. Counts are modelled; use them as SHARES, not head counts.
-- ---------------------------------------------------------------------------
create table area_profile_cells (
  id                bigint generated always as identity primary key,
  city_id           uuid not null references cities(id) on delete cascade,
  location          geography(Point, 4326) not null,
  -- Meta HRSL v1.5 (same model for all, so shares are consistent)
  pop_total         real,
  children_u5       real,
  youth_15_24       real,
  elderly_60p       real,
  women             real,
  -- GHS-BUILT-H 2018 average building height, over ~100 m sub-cells
  built_subcells    smallint,          -- sub-cells with buildings (of 25)
  low_rise          smallint,          -- avg height < 7 m   (1–2 floors)
  mid_rise          smallint,          -- 7–15 m             (3–5 floors)
  high_rise         smallint,          -- >= 15 m            (5+ floors)
  height_sum        real,              -- sum of avg heights over built sub-cells
  dataset_import_id uuid references dataset_imports(id) on delete set null
);
create index area_profile_cells_location_gix on area_profile_cells using gist (location);
create index area_profile_cells_city_idx on area_profile_cells (city_id);
alter table area_profile_cells enable row level security;
create policy "public read" on area_profile_cells for select using (true);

-- ---------------------------------------------------------------------------
-- Premium / aspirational brands (affluence hint). Editable; matched on normalized names.
-- ---------------------------------------------------------------------------
create table premium_brands (
  name_prefix  text primary key,   -- normalized name prefix, e.g. 'starbucks', 'third wave'
  display_name text not null,
  segment      text not null       -- 'cafe_dining', 'jewellery', 'apparel', 'beauty_wellness', 'fitness', 'healthcare'
);
alter table premium_brands enable row level security;
create policy "public read" on premium_brands for select using (true);

insert into premium_brands (name_prefix, display_name, segment) values
  ('starbucks', 'Starbucks', 'cafe_dining'), ('third wave', 'Third Wave Coffee', 'cafe_dining'),
  ('blue tokai', 'Blue Tokai', 'cafe_dining'), ('costa coffee', 'Costa Coffee', 'cafe_dining'),
  ('theobroma', 'Theobroma', 'cafe_dining'), ('smoor', 'SMOOR', 'cafe_dining'),
  ('haagen dazs', 'Häagen-Dazs', 'cafe_dining'), ('hard rock', 'Hard Rock Cafe', 'cafe_dining'),
  ('chili s', 'Chili''s', 'cafe_dining'), ('social ', 'SOCIAL', 'cafe_dining'),
  ('barbeque nation', 'Barbeque Nation', 'cafe_dining'), ('mainland china', 'Mainland China', 'cafe_dining'),
  ('foodhall', 'Foodhall', 'cafe_dining'), ('nature s basket', 'Nature''s Basket', 'cafe_dining'),
  ('tanishq', 'Tanishq', 'jewellery'), ('caratlane', 'CaratLane', 'jewellery'),
  ('malabar gold', 'Malabar Gold', 'jewellery'), ('kalyan jewellers', 'Kalyan Jewellers', 'jewellery'),
  ('marks and spencer', 'Marks & Spencer', 'apparel'), ('shoppers stop', 'Shoppers Stop', 'apparel'),
  ('lifestyle', 'Lifestyle', 'apparel'), ('westside', 'Westside', 'apparel'),
  ('tommy hilfiger', 'Tommy Hilfiger', 'apparel'), ('levi s', 'Levi''s', 'apparel'),
  ('jack & jones', 'Jack & Jones', 'apparel'), ('jack jones', 'Jack & Jones', 'apparel'),
  ('nike', 'Nike', 'apparel'), ('adidas', 'Adidas', 'apparel'), ('puma', 'PUMA', 'apparel'),
  ('skechers', 'Skechers', 'apparel'), ('van heusen', 'Van Heusen', 'apparel'),
  ('allen solly', 'Allen Solly', 'apparel'), ('raymond', 'Raymond', 'apparel'),
  ('u s polo', 'U.S. Polo Assn.', 'apparel'), ('fabindia', 'Fabindia', 'apparel'),
  ('biba', 'Biba', 'apparel'), ('global desi', 'Global Desi', 'apparel'),
  ('kama ayurveda', 'Kama Ayurveda', 'beauty_wellness'), ('nykaa luxe', 'Nykaa Luxe', 'beauty_wellness'),
  ('toni&guy', 'Toni&Guy', 'beauty_wellness'), ('toni & guy', 'Toni&Guy', 'beauty_wellness'),
  ('enrich', 'Enrich', 'beauty_wellness'), ('lakme salon', 'Lakmé Salon', 'beauty_wellness'),
  ('looks salon', 'Looks Salon', 'beauty_wellness'), ('bodycraft', 'Bodycraft', 'beauty_wellness'),
  ('kaya clinic', 'Kaya Clinic', 'beauty_wellness'),
  ('cult fit', 'cult.fit', 'fitness'), ('cult gym', 'cult.fit', 'fitness'),
  ('anytime fitness', 'Anytime Fitness', 'fitness'), ('gold s gym', 'Gold''s Gym', 'fitness'),
  ('cloudnine', 'Cloudnine', 'healthcare'), ('motherhood', 'Motherhood Hospital', 'healthcare'),
  ('manipal hospital', 'Manipal Hospitals', 'healthcare'), ('fortis', 'Fortis', 'healthcare');

-- ---------------------------------------------------------------------------
-- Which resident groups matter for which category (shown first, used in observations).
-- ---------------------------------------------------------------------------
create table category_profile_focus (
  business_category_id  uuid not null references business_categories(id) on delete cascade,
  group_slug            text not null check (group_slug in ('children_u5', 'youth_15_24', 'elderly_60p', 'women')),
  primary key (business_category_id, group_slug)
);
alter table category_profile_focus enable row level security;
create policy "public read" on category_profile_focus for select using (true);

insert into category_profile_focus (business_category_id, group_slug)
select bc.id, v.g
from (values
  ('kirana-grocery', 'children_u5'), ('kirana-grocery', 'women'),
  ('stationery-books', 'youth_15_24'), ('stationery-books', 'children_u5'),
  ('salon-personal-care', 'women'), ('salon-personal-care', 'youth_15_24'),
  ('gym-fitness', 'youth_15_24'),
  ('coaching-tuition', 'youth_15_24'), ('coaching-tuition', 'children_u5'),
  ('cafe-restaurant', 'youth_15_24'),
  ('pharmacy', 'elderly_60p'), ('pharmacy', 'children_u5'),
  ('clothing-footwear', 'women'), ('clothing-footwear', 'youth_15_24'),
  ('clinic-diagnostic', 'elderly_60p'), ('clinic-diagnostic', 'children_u5')
) v(cat, g)
join business_categories bc on bc.slug = v.cat;

-- ---------------------------------------------------------------------------
-- Premium brand count around a point (used by area_snapshot and the baselines worker).
-- ---------------------------------------------------------------------------
create or replace function premium_brands_near(p_lat double precision, p_lng double precision, p_radius_m int)
returns table (display_name text, segment text, n bigint)
language sql stable
as $$
  select pb.display_name, pb.segment, count(*) as n
  from businesses b
  join premium_brands pb on b.normalized_name like pb.name_prefix || '%'
  where st_dwithin(b.location, st_point(p_lng, p_lat, 4326)::geography, p_radius_m)
  group by 1, 2
  order by 3 desc;
$$;

-- area_snapshot: + resident profile sums, building character, premium brands.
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
  -- profile cells are ~450 m; use at least 700 m so small radii still get a few cells
  prof as (
    select sum(pop_total) pop_total, sum(children_u5) children_u5, sum(youth_15_24) youth_15_24,
           sum(elderly_60p) elderly_60p, sum(women) women,
           sum(built_subcells) built, sum(low_rise) low_rise, sum(mid_rise) mid_rise,
           sum(high_rise) high_rise, sum(height_sum) height_sum, count(*) cells
    from area_profile_cells c, pt
    where st_dwithin(c.location, pt.geom::geography, greatest(p_radius_m, 700))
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
    'profile', (select to_jsonb(prof) from prof),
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
