-- Localities search, coverage notes, city baselines for insights.

-- ---------------------------------------------------------------------------
-- Localities: ranking + attribution
-- ---------------------------------------------------------------------------
alter table localities add column rank smallint not null default 5;   -- lower = more important
alter table localities add column dataset_import_id uuid references dataset_imports(id) on delete set null;

-- Search localities first, then fall back to landmark businesses (e.g. "Kothrud Depot").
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
  landmark as (
    select b.name, 'landmark: ' || b.place_type as kind, 'business'::text as source,
           st_y(b.location::geometry), st_x(b.location::geometry),
           (similarity(b.normalized_name, lower(q.q)) * 0.5)::real
    from businesses b, c, q
    where length(q.q) >= 3 and b.city_id = c.id and b.normalized_name ilike '%' || lower(q.q) || '%'
    order by similarity(b.normalized_name, lower(q.q)) desc
    limit 5
  )
  select * from (select * from loc union all select * from landmark) x
  order by score desc
  limit least(greatest(p_limit, 1), 25);
$$;

-- ---------------------------------------------------------------------------
-- Coverage notes: editable, human-written data limitations
-- ---------------------------------------------------------------------------
create table coverage_notes (
  id                    uuid primary key default gen_random_uuid(),
  city_id               uuid references cities(id) on delete cascade,               -- null = all cities
  business_category_id  uuid references business_categories(id) on delete cascade, -- null = all categories
  coverage_level        text check (coverage_level in ('limited', 'partial', 'good')), -- optional override
  note                  text not null,
  created_at            timestamptz not null default now()
);
alter table coverage_notes enable row level security;
create policy "public read" on coverage_notes for select using (true);

insert into coverage_notes (city_id, business_category_id, coverage_level, note)
select null, null, null, n from (values
  ('Counts are mapped businesses from open data (Overture Maps). They are not a complete census of every business.'),
  ('Most records have no operating status, so a mapped business may have closed.'),
  ('Small, informal and street-side businesses are often missing from open map data.'),
  ('Some housing societies are labelled as landmarks in the source data; they are shown as "possible residential" and treated as uncertain.')
) v(n);

insert into coverage_notes (city_id, business_category_id, coverage_level, note)
select null, bc.id, v.level, v.note
from (values
  ('kirana-grocery',   'limited', 'Kirana and general stores are heavily under-mapped: many neighbourhood shops have no online listing. Treat competitor counts as a minimum.'),
  ('stationery-books', 'limited', 'Few stationery shops are mapped; photocopy and printing kiosks are often missing.'),
  ('coaching-tuition', 'partial', 'Home tuitions and small coaching classes are frequently unlisted.'),
  ('clothing-footwear','partial', 'Market-street and stall-based clothing sellers are often missing.')
) v(slug, level, note)
join business_categories bc on bc.slug = v.slug;

-- ---------------------------------------------------------------------------
-- Baselines: distribution of counts around sampled business locations per city,
-- so a location's count can be described relative to the city ("higher than 75%").
-- ---------------------------------------------------------------------------
create table category_baselines (
  city_id               uuid not null references cities(id) on delete cascade,
  business_category_id  uuid not null references business_categories(id) on delete cascade,
  radius_m              int not null,
  relationship_type     text not null,
  p25                   real not null,
  p50                   real not null,
  p75                   real not null,
  p90                   real not null,
  mean                  real not null,
  sample_size           int not null,
  dataset_release       text,
  computed_at           timestamptz not null default now(),
  primary key (city_id, business_category_id, radius_m, relationship_type)
);
alter table category_baselines enable row level security;
create policy "public read" on category_baselines for select using (true);

-- ---------------------------------------------------------------------------
-- Analysis tables: indexes + comparison status
-- ---------------------------------------------------------------------------
create index analyses_created_idx on analyses (created_at desc);
alter table neighbourhood_comparisons add column radius_metres int;
alter table neighbourhood_comparisons add column comparison_insights jsonb not null default '[]';
