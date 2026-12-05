export type Relationship = "direct" | "indirect" | "complementary" | "demand_indicator";
export const RELATIONSHIPS: Relationship[] = ["direct", "indirect", "complementary", "demand_indicator"];

export type SnapshotBusiness = {
  id: string; name: string; place_type: string; relationship: Relationship;
  distance_m: number; lat: number; lng: number;
  address: string | null; phone: string | null; website: string | null;
  /** Most specific source category (e.g. Overture "coffee_shop"). */
  source_category: string | null;
  /** Chain / brand display name when the business belongs to a detected chain. */
  brand: string | null;
  chain_key: string | null;
};

export type Band = "low" | "typical" | "high" | "very_high";

export type FormatShare = {
  source_category: string; label: string; relationship: Relationship;
  count: number; local_share: number; city_share: number | null;
};

export type Audience = {
  slug: string; name: string; description: string; relevance: "primary" | "secondary";
  /** Residents: modelled people. Others: number of mapped places (schools, offices…). */
  value: number | null; unit: "people" | "places";
  band: Band | null; baseline: Baseline | null; reliable: boolean;
  breakdown: { place_type: string; label: string; count: number }[];
};

export type Chains = {
  competitors_total: number;
  chain_competitors: number;
  independent_competitors: number;
  chain_share: number | null;
  brands: { name: string; count: number }[];
};

export type AgeGroup = "children_0_14" | "youth_15_24" | "young_adults_25_34" | "adults_35_59" | "elderly_60p" | "women_15_59";

/** Modelled share of residents in each group (WorldPop 2026 estimate), compared with the city. */
export type ResidentProfile = {
  /** Year the estimate is for (absent in analyses saved before the 2026 data). */
  year?: number;
  /**
   * varies = false when the source gives (nearly) the same share across the city: the age split
   * comes from census age ratios for large areas, so it often cannot tell neighbourhoods apart.
   * Then band and city_typical are null and the share is only a city-wide figure.
   */
  groups: { slug: AgeGroup; label: string; share: number; varies: boolean; band: Band | null; city_typical: [number, number] | null; focus: boolean }[];
};

/**
 * How built-up the area is (GHS-BUILT-H 2018 "average gross building height": building volume
 * spread over the whole ground, so it mixes height and how densely buildings cover the land).
 * Only meaningful relative to the city; it is NOT a floor count.
 */
export type AreaCharacter = {
  /** Built-up index in metres (volume ÷ ground area), for comparison only. */
  built_index: number;
  label: string;
  band: Band | null;
};

export type PremiumSignal = {
  count: number;
  brands: { name: string; segment: string; count: number }[];
  band: Band | null;
  city_typical: [number, number] | null;
};

export type PeoplePerShop = {
  local: number | null;
  city_norm: number | null;
  /** local / city_norm; >1 = more residents per shop than the city overall. */
  ratio_to_city: number | null;
  reliable: boolean;
};

export type Baseline = { p25: number; p50: number; p75: number; p90: number; mean: number; sample_size: number };
export type Baselines = Partial<Record<Relationship, Baseline>>;

export type CoverageLevel = "limited" | "partial" | "good";
export type Coverage = {
  level: CoverageLevel;
  direct_records_in_city: number;
  dataset_release: string | null;
  last_refreshed: string | null;
  notes: string[];
  local_warning: string | null;
  attribution: string;
};

export type EvidenceStatus = "observed_fact" | "inferred_pattern" | "hypothesis";
export type Insight = {
  title: string;
  description: string;
  insight_type: string;
  evidence_status: EvidenceStatus;
  confidence: "low" | "medium" | "high";
  supporting_metrics: Record<string, unknown>;
  supporting_source_ids: string[];
  limitations: string | null;
};

export type Metrics = {
  radius_m: number;
  area_km2: number;
  counts: Record<Relationship, number>;
  total_mapped_in_radius: number;
  direct_competitors_per_km2: number;
  mapped_businesses_per_km2: number;
  nearest_direct_competitor_m: number | null;
  direct_by_distance: { label: string; from_m: number; to_m: number; direct: number }[];
  by_place_type: { place_type: string; label: string; relationship: Relationship; count: number }[];
  baselines: Baselines;
  /** Modelled resident population within the radius (GHS-POP), null if no population data. */
  residents_estimate: number | null;
  residents_per_km2: number | null;
  residents_baseline: Baseline | null;
  /** "low" = known artefacts in this city's population grid; don't base observations on it. */
  residents_reliability: "ok" | "low";
  format_mix: FormatShare[];
  /** Formats common across the city but under-represented here (only with enough local competitors). */
  format_gaps: FormatShare[];
  chains: Chains;
  audiences: Audience[];
  people_per_shop: PeoplePerShop;
  /** null when the city has no profile data yet. */
  resident_profile: ResidentProfile | null;
  area_character: AreaCharacter | null;
  premium: PremiumSignal;
};

export class AnalysisError extends Error {
  constructor(message: string, readonly status = 422) { super(message); }
}
