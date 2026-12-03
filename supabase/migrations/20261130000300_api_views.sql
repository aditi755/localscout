-- Read-only API helpers for the web app (callable with the publishable key).

-- Enabled cities with plain-number centre/bounds.
create view cities_public with (security_invoker = true) as
select slug, name, state, coverage_status, last_data_refresh,
       st_y(centre::geometry) as lat, st_x(centre::geometry) as lng,
       st_xmin(bbox) as xmin, st_ymin(bbox) as ymin, st_xmax(bbox) as xmax, st_ymax(bbox) as ymax
from cities
where is_enabled;

-- Everything needed for one map click, as a single JSON value
-- (avoids PostgREST's 1000-row cap on set-returning RPCs).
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
    'businesses', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'place_type', place_type, 'relationship', relationship_type,
        'distance_m', round(distance_m::numeric), 'lat', lat, 'lng', lng,
        'address', address, 'phone', phone, 'website', website
      ) order by distance_m)
      from rows), '[]'::jsonb)
  );
$$;
