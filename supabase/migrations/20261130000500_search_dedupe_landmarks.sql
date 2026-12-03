-- search_locations: one landmark per distinct name (chains/duplicates were repeated).
create or replace function search_locations(p_city_slug text, p_q text, p_limit int default 10)
returns table (name text, kind text, source text, lat double precision, lng double precision, score real)
language sql stable
as $$
  with c as (select id from cities where slug = p_city_slug and is_enabled),
  q as (select trim(p_q) as q),
  loc as (
    select l.name, l.kind, 'locality'::text as source,
           st_y(l.location::geometry) as lat, st_x(l.location::geometry) as lng,
           (similarity(l.name, q.q)
             + case when l.name ilike q.q || '%' then 1 else 0 end
             + case when lower(l.name) = lower(q.q) then 1 else 0 end
             + (10 - l.rank) * 0.02)::real as score
    from localities l, c, q
    where l.city_id = c.id and (l.name % q.q or l.name ilike '%' || q.q || '%')
  ),
  landmark_candidates as (
    select b.name, b.normalized_name, 'landmark: ' || b.place_type as kind,
           st_y(b.location::geometry) as lat, st_x(b.location::geometry) as lng,
           similarity(b.normalized_name, lower(q.q)) as sim
    from businesses b, c, q
    where length(q.q) >= 3 and b.city_id = c.id and b.normalized_name ilike '%' || lower(q.q) || '%'
    order by sim desc
    limit 50
  ),
  landmark as (
    select distinct on (normalized_name) name, kind, 'business'::text as source, lat, lng, (sim * 0.5)::real as score
    from landmark_candidates
    order by normalized_name, sim desc
  )
  select * from (
    select * from loc
    union all
    select * from (select * from landmark order by score desc limit 5) l
  ) x
  order by score desc
  limit least(greatest(p_limit, 1), 25);
$$;
