-- 1) Storage: licence metadata lives once per import, not on every source record.
--    Each source record links to the import that produced it (provenance kept).
alter table dataset_imports add column licence_metadata jsonb;
alter table source_records add column dataset_import_id uuid references dataset_imports(id) on delete set null;
alter table source_records alter column licence_metadata drop not null;
update source_records set licence_metadata = null;

-- 2) Cities can be switched on/off without deleting their config.
alter table cities add column is_enabled boolean not null default true;
update cities set is_enabled = false where slug in ('mumbai', 'hyderabad', 'chennai');

drop policy "public read" on cities;
create policy "public read" on cities for select using (is_enabled);
