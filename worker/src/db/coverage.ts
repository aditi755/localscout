// City-level coverage stats (per place type and per category), recomputed after import or reclassify.
import type { TransactionSql } from "postgres";

export async function refreshCityCoverage(tx: TransactionSql, cityId: string, release: string | null) {
  await tx`delete from coverage_stats where city_id = ${cityId} and area_identifier = 'city'`;
  await tx`
    insert into coverage_stats (city_id, business_category_id, place_type, area_identifier, total_records, valid_records,
                                duplicate_records, records_with_coordinates, coverage_status, dataset_release)
    select ${cityId}, null, b.place_type, 'city', count(*) + coalesce(sum(sr.extra), 0), count(*), coalesce(sum(sr.extra), 0), count(*),
           case when count(*) >= 200 then 'good' when count(*) >= 50 then 'partial' else 'limited' end, ${release}
    from businesses b
    left join (select business_id, count(*) - 1 as extra from source_records group by business_id) sr on sr.business_id = b.id
    where b.city_id = ${cityId}
    group by b.place_type`;
  await tx`
    insert into coverage_stats (city_id, business_category_id, area_identifier, total_records, valid_records, records_with_coordinates, coverage_status, dataset_release)
    select ${cityId}, cr.business_category_id, 'city', count(b.id), count(b.id), count(b.id),
           case when count(b.id) >= 200 then 'good' when count(b.id) >= 50 then 'partial' else 'limited' end, ${release}
    from category_relationships cr
    left join businesses b on b.place_type = cr.related_place_type and b.city_id = ${cityId}
    where cr.relationship_type = 'direct'
    group by cr.business_category_id`;
}
