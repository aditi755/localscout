import "server-only";
import { randomUUID } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase-admin";
import type { ComparisonInput } from "@/lib/validation";
import { analyseArea } from "./engine";
import { formatPeople, position, radiusLabel } from "./insights";
import type { Insight } from "./types";

/** Compare 2–3 points with the same category and radius. Stores the result. */
export async function compareLocations(input: ComparisonInput) {
  const results = await Promise.all(
    input.locations.map((l) => analyseArea({ city: input.city, category: input.category, lat: l.lat, lng: l.lng, radius: input.radius })),
  );
  const labels = input.locations.map((l, i) => l.label ?? `Location ${String.fromCharCode(65 + i)}`);
  const first = results[0];

  const locations = results.map((r, i) => ({
    label: labels[i],
    lat: r.point.lat,
    lng: r.point.lng,
    metrics: {
      direct: r.metrics.counts.direct,
      indirect: r.metrics.counts.indirect,
      complementary: r.metrics.counts.complementary,
      demand_indicator: r.metrics.counts.demand_indicator,
      total_mapped_in_radius: r.metrics.total_mapped_in_radius,
      residents_estimate: r.metrics.residents_estimate,
      residents_reliability: r.metrics.residents_reliability,
      residents_vs_city: r.metrics.residents_estimate === null ? null : position(r.metrics.residents_estimate, r.metrics.residents_baseline ?? undefined)?.band ?? null,
      direct_competitors_per_km2: r.metrics.direct_competitors_per_km2,
      nearest_direct_competitor_m: r.metrics.nearest_direct_competitor_m,
      direct_vs_city: position(r.metrics.counts.direct, r.metrics.baselines.direct)?.band ?? null,
      demand_vs_city: position(r.metrics.counts.demand_indicator, r.metrics.baselines.demand_indicator)?.band ?? null,
      residents_per_competitor: r.metrics.people_per_shop.reliable ? r.metrics.people_per_shop.local : null,
      chain_share: r.metrics.chains.chain_share,
      chain_brands: r.metrics.chains.brands.map((b) => b.name),
      audiences: r.metrics.audiences.map((a) => ({ slug: a.slug, name: a.name, relevance: a.relevance, value: a.value, unit: a.unit, band: a.band, reliable: a.reliable })),
      format_mix: r.metrics.format_mix.slice(0, 6),
      by_place_type: r.metrics.by_place_type,
    },
    insights: r.insights,
  }));

  const insights = compareInsights(locations, input.radius, first.category.name, first.coverage.level, first.coverage.notes);

  const { data, error } = await supabaseAdmin().from("neighbourhood_comparisons").insert({
    analysis_group_id: randomUUID(),
    city_id: first.city.id,
    business_category_id: first.category.id,
    radius_metres: input.radius,
    location_parameters: input.locations.map((l, i) => ({ ...l, label: labels[i] })),
    comparison_metrics: {
      locations: locations.map((l) => ({ label: l.label, lat: l.lat, lng: l.lng, metrics: l.metrics })),
      coverage: first.coverage,
    },
    comparison_insights: insights,
  }).select("id, created_at").single();
  if (error) throw error;

  return {
    id: data.id,
    created_at: data.created_at,
    city: first.city,
    category: first.category,
    radius_m: input.radius,
    locations,
    comparison_insights: insights,
    coverage: first.coverage,
  };
}

type Loc = {
  label: string;
  metrics: {
    direct: number; demand_indicator: number; complementary: number; nearest_direct_competitor_m: number | null;
    total_mapped_in_radius: number; residents_estimate: number | null; residents_reliability: "ok" | "low";
    chain_share: number | null; chain_brands: string[];
    audiences: { slug: string; name: string; relevance: "primary" | "secondary"; value: number | null; unit: "people" | "places" }[];
  };
};

function compareInsights(locs: Loc[], radius: number, categoryName: string, level: string, notes: string[]): Omit<Insight, "supporting_source_ids">[] {
  const r = radiusLabel(radius);
  const out: Omit<Insight, "supporting_source_ids">[] = [];
  const conf = level === "good" ? "high" : level === "partial" ? "medium" : "low";
  const list = (key: keyof Loc["metrics"]) => locs.map((l) => `${l.label}: ${l.metrics[key] ?? "none"}`).join(", ");
  const byDirect = [...locs].sort((a, b) => a.metrics.direct - b.metrics.direct);

  out.push({
    title: `Fewest mapped competitors: ${byDirect[0].label}`,
    description: `Direct ${categoryName.toLowerCase()} competitors within ${r}: ${list("direct")}.`,
    insight_type: "comparison_competition", evidence_status: "observed_fact", confidence: conf,
    supporting_metrics: Object.fromEntries(locs.map((l) => [l.label, l.metrics.direct])),
    limitations: level === "good" ? null : notes[0] ?? null,
  });
  out.push({
    title: "Nearest competitor distance",
    description: `Nearest mapped direct competitor (m): ${list("nearest_direct_competitor_m")}.`,
    insight_type: "comparison_proximity", evidence_status: "observed_fact", confidence: conf,
    supporting_metrics: Object.fromEntries(locs.map((l) => [l.label, l.metrics.nearest_direct_competitor_m])),
    limitations: "Map positions can be off by tens of metres.",
  });
  // Non-resident audiences that matter for this category (students, workers, visitors).
  for (const a of locs[0].metrics.audiences.filter((x) => x.slug !== "residents")) {
    const val = (l: Loc) => l.metrics.audiences.find((x) => x.slug === a.slug)?.value ?? 0;
    const top = [...locs].sort((x, y) => val(y) - val(x))[0];
    out.push({
      title: `Most ${a.name.toLowerCase()} nearby: ${top.label}`,
      description: `Places related to ${a.name.toLowerCase()} within ${r} (${a.relevance} audience): ${locs.map((l) => `${l.label}: ${val(l)}`).join(", ")}.`,
      insight_type: "comparison_audience", evidence_status: "observed_fact", confidence: conf,
      supporting_metrics: Object.fromEntries(locs.map((l) => [l.label, val(l)])),
      limitations: "Counts of mapped places, not numbers of people.",
    });
  }
  if (locs.some((l) => (l.metrics.chain_share ?? 0) > 0)) {
    out.push({
      title: "Chains among competitors",
      description: `Share of mapped competitors that are chains: ${locs.map((l) => `${l.label}: ${l.metrics.chain_share === null ? "n/a" : `${Math.round(l.metrics.chain_share * 100)}%`}${l.metrics.chain_brands.length ? ` (${l.metrics.chain_brands.slice(0, 3).join(", ")})` : ""}`).join("; ")}.`,
      insight_type: "comparison_chains", evidence_status: "observed_fact", confidence: "medium",
      supporting_metrics: Object.fromEntries(locs.map((l) => [l.label, l.metrics.chain_share])),
      limitations: "Chains are detected from brand tags and repeated names; some may be missed.",
    });
  }

  // Only compare residents where the city's population grid is reliable.
  const hasResidents = locs.every((l) => l.metrics.residents_estimate !== null && l.metrics.residents_reliability === "ok");
  if (hasResidents) {
    const byRes = [...locs].sort((a, b) => b.metrics.residents_estimate! - a.metrics.residents_estimate!);
    out.push({
      title: `Most residents nearby: ${byRes[0].label}`,
      description: `Estimated residents within ${r}: ${locs.map((l) => `${l.label}: ≈${formatPeople(l.metrics.residents_estimate!)}`).join(", ")}. Residents per mapped direct competitor: ${locs.map((l) => `${l.label}: ${l.metrics.direct ? `≈${formatPeople(Math.round(l.metrics.residents_estimate! / l.metrics.direct))}` : "no competitors"}`).join(", ")}.`,
      insight_type: "comparison_residents", evidence_status: "observed_fact", confidence: "medium",
      supporting_metrics: Object.fromEntries(locs.map((l) => [l.label, l.metrics.residents_estimate])),
      limitations: "Modelled 2025 estimate (GHS-POP, EC JRC), not a census count; residents are not customers.",
    });
  }

  // Demand signal for the hypothesis: residents if available (more complete), else mapped demand indicators.
  const demand = (l: Loc) => (hasResidents ? l.metrics.residents_estimate! : l.metrics.demand_indicator);
  const best = byDirect[0];
  const medianDemand = demand([...locs].sort((a, b) => demand(a) - demand(b))[Math.floor(locs.length / 2)]);
  if (best.metrics.direct < byDirect[1].metrics.direct && demand(best) >= medianDemand) {
    out.push({
      title: `${best.label} may be the less contested option`,
      description: `${best.label} has the fewest mapped competitors and at least the median ${hasResidents ? "estimated resident population" : "number of demand indicators"} among the compared locations. This is a lead to check on the ground, not a recommendation.`,
      insight_type: "comparison_hypothesis", evidence_status: "hypothesis", confidence: "low",
      supporting_metrics: { direct: best.metrics.direct, demand_indicator: best.metrics.demand_indicator, residents_estimate: best.metrics.residents_estimate },
      limitations: "Unmapped competitors, rent, visibility and footfall are not captured. Validate locally.",
    });
  }
  if (locs.some((l) => l.metrics.total_mapped_in_radius < 15)) {
    out.push({
      title: "Uneven data between locations",
      description: `Some compared locations have very few mapped businesses (${list("total_mapped_in_radius")} total), so differences may reflect mapping gaps.`,
      insight_type: "data_quality", evidence_status: "observed_fact", confidence: "high",
      supporting_metrics: Object.fromEntries(locs.map((l) => [l.label, l.metrics.total_mapped_in_radius])),
      limitations: null,
    });
  }
  return out;
}

export async function getComparison(id: string) {
  const { data, error } = await supabaseAdmin().from("neighbourhood_comparisons")
    .select("id, radius_metres, location_parameters, comparison_metrics, comparison_insights, created_at, cities(slug, name), business_categories(slug, name)")
    .eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}
