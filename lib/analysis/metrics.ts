// Deterministic metrics from an area snapshot. No AI, no estimates beyond the source data.
import {
  RELATIONSHIPS,
  type AgeGroup, type AreaCharacter, type Audience, type Band, type Baseline, type Baselines, type Chains, type FormatShare,
  type Metrics, type PeoplePerShop, type PremiumSignal, type Relationship, type ResidentProfile, type SnapshotBusiness,
} from "./types";

const BAND_EDGES = [250, 500, 1000, 2000] as const;
const GAP_MIN_COMPETITORS = 10;   // only look for format gaps with enough local competitors
const GAP_MIN_CITY_SHARE = 0.05;  // format must be reasonably common across the city

export type AudienceConfig = { slug: string; name: string; description: string; place_types: string[]; relevance: "primary" | "secondary" };

export type MetricInputs = {
  businesses: SnapshotBusiness[];
  radiusM: number;
  totalMapped: number;
  baselines: Baselines;
  placeTypeLabel: (slug: string) => string;
  residents: { estimate: number | null; baseline: Baseline | null; reliability: "ok" | "low" };
  cityFormatShares: Map<string, number>;          // source_category -> city share among competitors
  audiences: AudienceConfig[];                     // groups relevant to this category
  audienceBaselines: Map<string, Baseline>;        // audience slug -> baseline at this radius
  contextCounts: Record<string, number>;           // place_type -> count within radius (all categories)
  cityResidentsPerDirect: number | null;
  /** Sums of area_profile_cells (building character) around the point (null if none). */
  profile: ProfileSums | null;
  /** Sums of age_cells (WorldPop 2026) around the point (null if none). */
  ages: AgeSums | null;
  premiumBrands: { name: string; segment: string; count: number }[];
  /** area_baselines for this city + radius, keyed by metric (share:*, built:*, premium_brands). */
  areaBaselines: Map<string, Baseline>;
  /** Age groups that matter most for this category. */
  focusGroups: AgeGroup[];
};

export type ProfileSums = { built: number | null; height_sum: number | null; cells: number };
export type AgeSums = { total: number | null; cells: number } & Record<AgeGroup, number | null>;

export const AGE_YEAR = 2026;
const AGE_GROUPS: AgeGroup[] = ["children_0_14", "youth_15_24", "young_adults_25_34", "adults_35_59", "elderly_60p", "women_15_59"];
const AGE_LABELS: Record<AgeGroup, string> = {
  children_0_14: "Children (0–14)",
  youth_15_24: "Young people (15–24)",
  young_adults_25_34: "Young adults (25–34)",
  adults_35_59: "Middle-aged adults (35–59)",
  elderly_60p: "Older people (60+)",
  women_15_59: "Women aged 15–59",
};

/** Plain description of how built-up an area is, relative to the city (the index is not a floor count). */
function characterLabel(band: Band | null) {
  switch (band) {
    case "very_high": return "Much more built-up than most of the city: tall and closely packed buildings";
    case "high": return "More built-up than most of the city: taller or more closely packed buildings";
    case "low": return "Less built-up than most of the city: lower or more spread-out buildings";
    case "typical": return "About as built-up as most of the city";
    default: return "Built-up level unknown";
  }
}

const typical = (b: Baseline | undefined): [number, number] | null => (b && b.sample_size >= 50 ? [b.p25, b.p75] : null);

export function bandOf(v: number, b: Baseline | null | undefined): Band | null {
  if (!b || b.sample_size < 50) return null;
  if (v > b.p90) return "very_high";
  if (v > b.p75) return "high";
  if (v < b.p25) return "low";
  return "typical";
}

/** "fast_food_restaurant" -> "Fast food restaurant" */
export function humanize(sourceCategory: string) {
  const s = sourceCategory.replace(/_/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function computeMetrics(i: MetricInputs): Metrics {
  const { businesses, radiusM, totalMapped, baselines, placeTypeLabel, residents } = i;
  const areaKm2 = (Math.PI * radiusM * radiusM) / 1e6;
  const counts = Object.fromEntries(RELATIONSHIPS.map((r) => [r, 0])) as Record<Relationship, number>;
  const byType = new Map<string, { relationship: Relationship; count: number }>();
  for (const b of businesses) {
    counts[b.relationship]++;
    const e = byType.get(b.place_type) ?? { relationship: b.relationship, count: 0 };
    e.count++;
    byType.set(b.place_type, e);
  }
  const direct = businesses.filter((b) => b.relationship === "direct");
  const competitors = businesses.filter((b) => b.relationship === "direct" || b.relationship === "indirect");
  const edges = BAND_EDGES.filter((e) => e <= radiusM);
  const bands = edges.map((to, idx) => {
    const from = idx === 0 ? 0 : edges[idx - 1];
    return { label: `${from}–${to} m`, from_m: from, to_m: to, direct: direct.filter((b) => b.distance_m >= from && b.distance_m < to).length };
  });

  // ---- format mix (competitors by detailed source category) ----------------------------
  const fmt = new Map<string, { relationship: Relationship; count: number }>();
  for (const b of competitors) {
    const k = b.source_category ?? b.place_type;
    const e = fmt.get(k) ?? { relationship: b.relationship, count: 0 };
    e.count++;
    fmt.set(k, e);
  }
  const format_mix: FormatShare[] = [...fmt]
    .map(([source_category, v]) => ({
      source_category, label: humanize(source_category), relationship: v.relationship, count: v.count,
      local_share: round(v.count / Math.max(1, competitors.length), 3),
      city_share: i.cityFormatShares.has(source_category) ? round(i.cityFormatShares.get(source_category)!, 3) : null,
    }))
    .sort((a, b) => b.count - a.count);
  const format_gaps: FormatShare[] = competitors.length < GAP_MIN_COMPETITORS ? [] :
    [...i.cityFormatShares]
      .filter(([, share]) => share >= GAP_MIN_CITY_SHARE)
      .map(([source_category, city_share]) => {
        const local = fmt.get(source_category)?.count ?? 0;
        return { source_category, label: humanize(source_category), relationship: "direct" as Relationship, count: local, local_share: round(local / competitors.length, 3), city_share: round(city_share, 3) };
      })
      .filter((g) => g.local_share < g.city_share / 2)
      .sort((a, b) => b.city_share - a.city_share)
      .slice(0, 3);

  // ---- chains vs independents (direct competitors) --------------------------------------
  const brandCounts = new Map<string, number>();
  let chainCompetitors = 0;
  for (const b of direct) {
    if (!b.chain_key) continue;
    chainCompetitors++;
    const name = b.brand ?? b.chain_key;
    brandCounts.set(name, (brandCounts.get(name) ?? 0) + 1);
  }
  const chains: Chains = {
    competitors_total: direct.length,
    chain_competitors: chainCompetitors,
    independent_competitors: direct.length - chainCompetitors,
    chain_share: direct.length ? round(chainCompetitors / direct.length, 3) : null,
    brands: [...brandCounts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 8),
  };

  // ---- audiences ("who's around") --------------------------------------------------------
  const audiences: Audience[] = i.audiences.map((a) => {
    if (a.slug === "residents") {
      const reliable = residents.reliability === "ok";
      return {
        slug: a.slug, name: a.name, description: a.description, relevance: a.relevance,
        value: residents.estimate, unit: "people",
        band: reliable && residents.estimate !== null ? bandOf(residents.estimate, residents.baseline) : null,
        baseline: residents.baseline, reliable, breakdown: [],
      };
    }
    const breakdown = a.place_types
      .map((t) => ({ place_type: t, label: placeTypeLabel(t), count: i.contextCounts[t] ?? 0 }))
      .filter((x) => x.count > 0)
      .sort((x, y) => y.count - x.count);
    const value = breakdown.reduce((s, x) => s + x.count, 0);
    const baseline = i.audienceBaselines.get(a.slug) ?? null;
    return {
      slug: a.slug, name: a.name, description: a.description, relevance: a.relevance,
      value, unit: "places", band: bandOf(value, baseline), baseline, reliable: true, breakdown,
    };
  });

  // ---- people per shop --------------------------------------------------------------------
  const reliable = residents.reliability === "ok";
  const local = residents.estimate !== null && direct.length ? Math.round(residents.estimate / direct.length) : null;
  const people_per_shop: PeoplePerShop = {
    local,
    city_norm: i.cityResidentsPerDirect,
    ratio_to_city: local !== null && i.cityResidentsPerDirect ? round(local / i.cityResidentsPerDirect, 2) : null,
    reliable,
  };

  // ---- who lives here: age mix (shares), building character, premium brands -------------
  const p = i.profile;
  const ag = i.ages;
  const pop = ag?.total ?? 0;
  const resident_profile: ResidentProfile | null = ag && pop >= 100
    ? {
        year: AGE_YEAR,
        groups: AGE_GROUPS
          .map((g) => {
            const share = round((ag[g] ?? 0) / pop, 3);
            const b = i.areaBaselines.get(`share:${g}`);
            // The city's middle range must span at least 10% of the typical share, or nearby areas
            // differ too little for "more/fewer than usual" to mean anything.
            const varies = !!b && b.sample_size >= 50 && b.p50 > 0 && (b.p75 - b.p25) / b.p50 >= 0.1;
            return {
              slug: g, label: AGE_LABELS[g], share, varies,
              band: varies ? bandOf(share, b) : null, city_typical: varies ? typical(b) : null,
              focus: i.focusGroups.includes(g),
            };
          })
          .sort((a, b) => Number(b.focus) - Number(a.focus)),
      }
    : null;
  const built = p?.built ?? 0;
  const area_character: AreaCharacter | null = p && built >= 5
    ? (() => {
        const index = round((p.height_sum ?? 0) / built, 1);
        const band = bandOf(index, i.areaBaselines.get("built:avg_height"));
        return { built_index: index, label: characterLabel(band), band };
      })()
    : null;
  const premiumCount = i.premiumBrands.reduce((s, b) => s + b.count, 0);
  const premium: PremiumSignal = {
    count: premiumCount,
    brands: i.premiumBrands,
    band: bandOf(premiumCount, i.areaBaselines.get("premium_brands")),
    city_typical: typical(i.areaBaselines.get("premium_brands")),
  };

  return {
    radius_m: radiusM,
    area_km2: round(areaKm2, 3),
    counts,
    total_mapped_in_radius: totalMapped,
    direct_competitors_per_km2: round(counts.direct / areaKm2, 1),
    mapped_businesses_per_km2: round(totalMapped / areaKm2, 1),
    nearest_direct_competitor_m: direct[0]?.distance_m ?? null,
    direct_by_distance: bands,
    by_place_type: [...byType]
      .map(([place_type, v]) => ({ place_type, label: placeTypeLabel(place_type), ...v }))
      .sort((a, b) => b.count - a.count),
    baselines,
    residents_estimate: residents.estimate,
    residents_per_km2: residents.estimate === null ? null : Math.round(residents.estimate / areaKm2),
    residents_baseline: residents.baseline,
    residents_reliability: residents.reliability,
    format_mix,
    format_gaps,
    chains,
    audiences,
    people_per_shop,
    resident_profile,
    area_character,
    premium,
  };
}

/** Flatten metrics into analysis_metrics rows (name / numeric value / metadata). */
export function metricsToRows(m: Metrics) {
  const rows: { metric_name: string; metric_value: number | null; metadata: Record<string, unknown> }[] = [
    { metric_name: "radius_m", metric_value: m.radius_m, metadata: {} },
    { metric_name: "area_km2", metric_value: m.area_km2, metadata: {} },
    { metric_name: "total_mapped_in_radius", metric_value: m.total_mapped_in_radius, metadata: {} },
    { metric_name: "direct_competitors_per_km2", metric_value: m.direct_competitors_per_km2, metadata: {} },
    { metric_name: "mapped_businesses_per_km2", metric_value: m.mapped_businesses_per_km2, metadata: {} },
    { metric_name: "nearest_direct_competitor_m", metric_value: m.nearest_direct_competitor_m, metadata: {} },
    { metric_name: "direct_by_distance", metric_value: null, metadata: { bands: m.direct_by_distance } },
    { metric_name: "by_place_type", metric_value: null, metadata: { items: m.by_place_type } },
    { metric_name: "residents_estimate", metric_value: m.residents_estimate, metadata: { reliability: m.residents_reliability, ...(m.residents_baseline ? { city_baseline: m.residents_baseline } : {}) } },
    { metric_name: "residents_per_km2", metric_value: m.residents_per_km2, metadata: {} },
    { metric_name: "format_mix", metric_value: m.format_mix.length, metadata: { items: m.format_mix, gaps: m.format_gaps } },
    { metric_name: "chain_share", metric_value: m.chains.chain_share, metadata: { chains: m.chains } },
    { metric_name: "audiences", metric_value: null, metadata: { items: m.audiences } },
    { metric_name: "residents_per_direct_competitor", metric_value: m.people_per_shop.local, metadata: { people_per_shop: m.people_per_shop } },
    { metric_name: "resident_profile", metric_value: null, metadata: { profile: m.resident_profile } },
    { metric_name: "area_built_index", metric_value: m.area_character?.built_index ?? null, metadata: { character: m.area_character } },
    { metric_name: "premium_brands", metric_value: m.premium.count, metadata: { premium: m.premium } },
  ];
  for (const r of RELATIONSHIPS) {
    rows.push({ metric_name: `count_${r}`, metric_value: m.counts[r], metadata: m.baselines[r] ? { city_baseline: m.baselines[r] } : {} });
  }
  return rows;
}

/** Rebuild the Metrics object from stored rows. */
export function rowsToMetrics(rows: { metric_name: string; metric_value: number | null; metadata: Record<string, unknown> | null }[]): Metrics {
  const get = (n: string) => rows.find((r) => r.metric_name === n);
  const meta = <T>(n: string, key: string) => get(n)?.metadata?.[key] as T | undefined;
  const counts = {} as Record<Relationship, number>;
  const baselines: Baselines = {};
  for (const r of RELATIONSHIPS) {
    counts[r] = get(`count_${r}`)?.metric_value ?? 0;
    const b = meta<Baselines[Relationship]>(`count_${r}`, "city_baseline");
    if (b) baselines[r] = b;
  }
  return {
    radius_m: get("radius_m")?.metric_value ?? 0,
    area_km2: get("area_km2")?.metric_value ?? 0,
    counts,
    total_mapped_in_radius: get("total_mapped_in_radius")?.metric_value ?? 0,
    direct_competitors_per_km2: get("direct_competitors_per_km2")?.metric_value ?? 0,
    mapped_businesses_per_km2: get("mapped_businesses_per_km2")?.metric_value ?? 0,
    nearest_direct_competitor_m: get("nearest_direct_competitor_m")?.metric_value ?? null,
    direct_by_distance: meta<Metrics["direct_by_distance"]>("direct_by_distance", "bands") ?? [],
    by_place_type: meta<Metrics["by_place_type"]>("by_place_type", "items") ?? [],
    baselines,
    residents_estimate: get("residents_estimate")?.metric_value ?? null,
    residents_per_km2: get("residents_per_km2")?.metric_value ?? null,
    residents_baseline: meta<Metrics["residents_baseline"]>("residents_estimate", "city_baseline") ?? null,
    residents_reliability: meta<Metrics["residents_reliability"]>("residents_estimate", "reliability") ?? "ok",
    format_mix: meta<Metrics["format_mix"]>("format_mix", "items") ?? [],
    format_gaps: meta<Metrics["format_gaps"]>("format_mix", "gaps") ?? [],
    chains: meta<Metrics["chains"]>("chain_share", "chains") ?? { competitors_total: 0, chain_competitors: 0, independent_competitors: 0, chain_share: null, brands: [] },
    audiences: meta<Metrics["audiences"]>("audiences", "items") ?? [],
    people_per_shop: meta<Metrics["people_per_shop"]>("residents_per_direct_competitor", "people_per_shop") ?? { local: null, city_norm: null, ratio_to_city: null, reliable: false },
    resident_profile: meta<Metrics["resident_profile"]>("resident_profile", "profile") ?? null,
    area_character: meta<Metrics["area_character"]>("area_built_index", "character") ?? null,
    premium: meta<Metrics["premium"]>("premium_brands", "premium") ?? { count: 0, brands: [], band: null, city_typical: null },
  };
}

function round(n: number, dp: number) {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}
