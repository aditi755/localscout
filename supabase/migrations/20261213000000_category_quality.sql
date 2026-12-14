-- Category quality: every business keeps the type its source gave it (source_place_type) and gets a
-- checked type (place_type) from worker/src/classify.ts, plus how sure we are and why.
-- Manual corrections live in category_overrides, keyed by the source record so they survive re-imports.

insert into place_types (slug, name, "group") values
  ('unclassified', 'Other / unclear category', 'other')
on conflict (slug) do nothing;

alter table businesses
  add column if not exists source_place_type   text references place_types(slug) on update cascade,
  add column if not exists category_confidence real,
  add column if not exists category_method     text,   -- source | source+name | name | rule | vetoed | override
  add column if not exists category_reason     text;

create table if not exists category_overrides (
  source_name      text not null,
  source_record_id text not null,
  place_type       text not null references place_types(slug) on update cascade,
  note             text,
  created_by       text,
  created_at       timestamptz not null default now(),
  primary key (source_name, source_record_id)
);
alter table category_overrides enable row level security;
create policy "public read" on category_overrides for select using (true);

-- Spatial query: unchanged, except the detailed source category is only reported when the checked
-- type still agrees with the source (otherwise "fitness_trainer" would label a maths class).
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
    case when b.place_type = coalesce(b.source_place_type, b.place_type) then b.raw_categories[1] end as source_category,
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
