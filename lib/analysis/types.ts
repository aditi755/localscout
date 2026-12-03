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
};

export class AnalysisError extends Error {
  constructor(message: string, readonly status = 422) { super(message); }
}
