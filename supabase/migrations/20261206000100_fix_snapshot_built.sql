-- Fix: in area_snapshot the CTE 'built' shared its name with its column 'built', so to_jsonb(built)
-- returned the column value instead of the row. Rename the CTE to bld.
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
  bld as (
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
    'profile', (select to_jsonb(bld) from bld),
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
