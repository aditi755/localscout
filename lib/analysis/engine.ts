import "server-only";
import { supabaseServer } from "@/lib/supabase";
import { getCoverage } from "./coverage";
import { buildInsights } from "./insights";
import { computeMetrics, type AgeSums, type AudienceConfig, type ProfileSums } from "./metrics";
import { AnalysisError, type AgeGroup, type Baseline, type Baselines, type SnapshotBusiness } from "./types";

export type AreaQuery = { city: string; category: string; lat: number; lng: number; radius: number };

/** What open data cannot tell a business owner (shown with every analysis). */
export const DATA_GAPS = [
  "How much people here earn or spend. We only show hints: building types and premium brands nearby.",
  "How many people walk past, and when.",
  "How well the other shops are doing: their sales, ratings or reviews.",
  "Rent, and whether a shop space is free.",
  "Shops that aren't listed online, which is common for small ones.",
];

let placeTypeNames: Map<string, string> | null = null;

async function placeTypeLabeller() {
  if (!placeTypeNames) {
    const { data, error } = await supabaseServer().from("place_types").select("slug, name");
    if (error) throw error;
    placeTypeNames = new Map(data.map((p) => [p.slug, p.name]));
  }
  const names = placeTypeNames;
  return (slug: string) => names.get(slug) ?? slug.replace(/_/g, " ");
}

/** Run the full deterministic analysis for one point. Reads only; stores nothing. */
export async function analyseArea(q: AreaQuery) {
  const db = supabaseServer();
  const [cityRes, catRes, snapRes, label] = await Promise.all([
    db.from("cities").select("id, slug, name, last_data_refresh, population_reliability").eq("slug", q.city).maybeSingle(),
    db.from("business_categories").select("id, slug, name").eq("slug", q.category).maybeSingle(),
    db.rpc("area_snapshot", { p_lat: q.lat, p_lng: q.lng, p_radius_m: q.radius, p_category_slug: q.category }),
    placeTypeLabeller(),
  ]);
  for (const r of [cityRes, catRes, snapRes]) if (r.error) throw r.error;
  const city = cityRes.data, category = catRes.data;
  if (!city) throw new AnalysisError(`Unknown or disabled city '${q.city}'`, 404);
  if (!category) throw new AnalysisError(`Unknown category '${q.category}'`, 404);

  const snap = snapRes.data as {
    city: string | null; total_mapped: number; residents_estimate: number | null;
    context_counts: Record<string, number>; businesses: SnapshotBusiness[];
    profile: ProfileSums | null; ages: AgeSums | null; premium_brands: { name: string; segment: string; count: number }[];
  };
  if (!snap.city) throw new AnalysisError("This spot is outside the cities we cover. Tap inside the city, or search for a neighbourhood.");
  if (snap.city !== city.slug) throw new AnalysisError(`This spot isn't in ${city.name}. Change the city, or tap somewhere inside ${city.name}.`);

  const [baseRes, areaRes, fmtRes, audRes, normRes, focusRes, coverage] = await Promise.all([
    db.from("category_baselines").select("relationship_type, p25, p50, p75, p90, mean, sample_size")
      .eq("city_id", city.id).eq("business_category_id", category.id).eq("radius_m", q.radius),
    db.from("area_baselines").select("metric, p25, p50, p75, p90, mean, sample_size")
      .eq("city_id", city.id).eq("radius_m", q.radius),
    db.from("category_format_shares").select("source_category, share")
      .eq("city_id", city.id).eq("business_category_id", category.id),
    db.from("category_audiences").select("relevance, audience_groups(slug, name, description, place_types, sort_order)")
      .eq("business_category_id", category.id),
    db.from("category_city_norms").select("residents_per_direct")
      .eq("city_id", city.id).eq("business_category_id", category.id).maybeSingle(),
    db.from("category_profile_focus").select("group_slug").eq("business_category_id", category.id),
    getCoverage(db, city.id, category.id, city.last_data_refresh),
  ]);
  for (const r of [baseRes, areaRes, fmtRes, audRes, normRes, focusRes]) if (r.error) throw r.error;

  const baselines: Baselines = Object.fromEntries(
    (baseRes.data ?? []).map(({ relationship_type, ...b }) => [relationship_type, b]),
  );
  const areaBaselines = new Map<string, Baseline>((areaRes.data ?? []).map(({ metric, ...b }) => [metric, b]));
  type AudRow = { relevance: "primary" | "secondary"; audience_groups: { slug: string; name: string; description: string; place_types: string[]; sort_order: number } };
  const audiences: AudienceConfig[] = ((audRes.data ?? []) as unknown as AudRow[])
    .sort((a, b) => (a.relevance === b.relevance ? a.audience_groups.sort_order - b.audience_groups.sort_order : a.relevance === "primary" ? -1 : 1))
    .map((a) => ({ ...a.audience_groups, relevance: a.relevance }));

  const metrics = computeMetrics({
    businesses: snap.businesses,
    radiusM: q.radius,
    totalMapped: snap.total_mapped,
    baselines,
    placeTypeLabel: label,
    residents: {
      estimate: snap.residents_estimate === null ? null : Number(snap.residents_estimate),
      baseline: areaBaselines.get("residents_estimate") ?? null,
      reliability: city.population_reliability === "low" ? "low" : "ok",
    },
    cityFormatShares: new Map((fmtRes.data ?? []).map((f) => [f.source_category, f.share])),
    audiences,
    audienceBaselines: new Map([...areaBaselines].filter(([k]) => k.startsWith("audience:")).map(([k, v]) => [k.slice(9), v])),
    contextCounts: snap.context_counts ?? {},
    cityResidentsPerDirect: normRes.data?.residents_per_direct ?? null,
    profile: snap.profile && snap.profile.cells > 0 ? snap.profile : null,
    ages: snap.ages && snap.ages.cells > 0 ? snap.ages : null,
    premiumBrands: (snap.premium_brands ?? []).map((b) => ({ ...b, count: Number(b.count) })),
    areaBaselines,
    focusGroups: (focusRes.data ?? []).map((f) => f.group_slug as AgeGroup),
  });
  if (metrics.total_mapped_in_radius < 15) {
    coverage.local_warning = "Very few mapped businesses around this point; results may reflect mapping gaps.";
  }
  const insights = buildInsights({ categorySlug: category.slug, metrics, businesses: snap.businesses, coverage, categoryName: category.name, cityName: city.name });

  return {
    city: { id: city.id, slug: city.slug, name: city.name },
    category: { id: category.id, slug: category.slug, name: category.name },
    point: { lat: q.lat, lng: q.lng },
    metrics,
    insights,
    coverage,
    data_gaps: DATA_GAPS,
    businesses: snap.businesses,
  };
}

export type AreaAnalysis = Awaited<ReturnType<typeof analyseArea>>;
