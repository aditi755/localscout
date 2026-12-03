import type { SupabaseClient } from "@supabase/supabase-js";
import type { Coverage, CoverageLevel } from "./types";

const SEVERITY: Record<CoverageLevel, number> = { limited: 0, partial: 1, good: 2 };
const ATTRIBUTION = "Business data: Overture Maps Foundation (CDLA-Permissive-2.0 / ODbL by source). Map & place names: © OpenStreetMap contributors. Population: GHS-POP R2023A, © European Union (CC BY 4.0).";

/** City + category data coverage: counts, dataset release and human-written limitation notes. */
export async function getCoverage(db: SupabaseClient, cityId: string, categoryId: string, lastRefreshed: string | null): Promise<Coverage> {
  const [stats, notes] = await Promise.all([
    db.from("coverage_stats").select("total_records, coverage_status, dataset_release")
      .eq("city_id", cityId).eq("business_category_id", categoryId).eq("area_identifier", "city").maybeSingle(),
    db.from("coverage_notes").select("note, coverage_level, city_id, business_category_id"),
  ]);
  if (stats.error) throw stats.error;
  if (notes.error) throw notes.error;
  notes.data = (notes.data ?? []).filter(
    (n) => (!n.city_id || n.city_id === cityId) && (!n.business_category_id || n.business_category_id === categoryId),
  );

  let level: CoverageLevel = (stats.data?.coverage_status as CoverageLevel) ?? "limited";
  for (const n of notes.data ?? []) {
    const override = n.coverage_level as CoverageLevel | null;
    if (override && SEVERITY[override] < SEVERITY[level]) level = override;
  }
  // Category-specific notes first, then general ones.
  const sorted = [...(notes.data ?? [])].sort((a, b) => Number(!!b.business_category_id) - Number(!!a.business_category_id));
  return {
    level,
    direct_records_in_city: stats.data?.total_records ?? 0,
    dataset_release: stats.data?.dataset_release ?? null,
    last_refreshed: lastRefreshed,
    notes: sorted.map((n) => n.note),
    local_warning: null,
    attribution: ATTRIBUTION,
  };
}
