-- Per-city reliability of the modelled population grid.
-- Bengaluru: both GHS-POP and Meta HRSL show a census-unit artefact (south/east Bengaluru —
-- HSR Layout, Koramangala, Marathahalli, Whitefield — at ~1,000/km², core wards at 50,000+/km²).
alter table cities add column population_reliability text not null default 'ok'
  check (population_reliability in ('ok', 'low'));
update cities set population_reliability = 'low' where slug = 'bengaluru';

insert into coverage_notes (city_id, business_category_id, coverage_level, note)
select id, null, null,
  'Resident estimates for Bengaluru are unreliable: the population model spreads old census totals over coarse areas, so south and east Bengaluru (e.g. HSR Layout, Koramangala, Marathahalli, Whitefield) are heavily undercounted. They are shown for reference only and not used in observations.'
from cities where slug = 'bengaluru';
