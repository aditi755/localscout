// Transparent, rule-based observations, ordered the way a business owner reads them:
//   1. who's around  2. people per shop  3. competition (incl. chains)  4. format mix
//   5. what draws people  6. patterns  7. hypotheses.
// Every statement is derived from computed metrics, labelled observed_fact / inferred_pattern /
// hypothesis, and carries its limitations. Never claims success, profitability, or that low
// competition means high demand.
import { term } from "@/lib/plain";
import type { Audience, Band, Baseline, Coverage, Insight, Metrics, SnapshotBusiness } from "./types";

type Ctx = {
  categorySlug: string;
  metrics: Metrics;
  businesses: SnapshotBusiness[];
  coverage: Coverage;
  categoryName: string;
  cityName: string;
};

const VALIDATE = "Validate locally: visit at different times of day and talk to nearby shop owners.";
const POPULATION_SOURCE = "Modelled 2025 estimate (GHS-POP, EC JRC), not a census count. Residents are not the same as customers.";

/** Indian-style grouping, rounded to 2 significant figures above 1,000 (it is an estimate). */
export function formatPeople(n: number) {
  const rounded = n >= 1000 ? Number(n.toPrecision(2)) : Math.round(n);
  return rounded.toLocaleString("en-IN");
}

export function radiusLabel(m: number) {
  return m < 1000 ? `${m} m` : `${m / 1000} km`;
}


/** Where a value sits in the city's sampled distribution, in plain words. */
export function position(v: number, b: Baseline | undefined): { band: Band; text: string } | null {
  if (!b || b.sample_size < 50) return null;
  if (v > b.p90) return { band: "very_high", text: "higher than about 90% of sampled locations" };
  if (v > b.p75) return { band: "high", text: "higher than about 75% of sampled locations" };
  if (v < b.p25) return { band: "low", text: "lower than about 75% of sampled locations" };
  return { band: "typical", text: `within the typical range (${formatPeople(b.p25)}–${formatPeople(b.p75)})` };
}

const BAND_WORDS: Record<Band, string> = {
  low: "fewer than at most locations in",
  typical: "typical for",
  high: "more than at most locations in",
  very_high: "far more than at most locations in",
};

function confidenceFromCoverage(c: Coverage): Insight["confidence"] {
  return c.level === "good" ? "high" : c.level === "partial" ? "medium" : "low";
}

function listCounts(items: { label: string; count: number }[], n = 4) {
  return items.slice(0, n).map((x) => `${x.label.toLowerCase()}: ${x.count}`).join(", ");
}

function audienceInsight(a: Audience, r: string, cityName: string, categoryName: string, coverageNotes: string[]): Insight | null {
  const relevance = a.relevance === "primary" ? `a key audience for ${categoryName.toLowerCase()}` : `a secondary audience for ${categoryName.toLowerCase()}`;
  if (a.slug === "residents") {
    if (a.value === null) return null;
    if (!a.reliable) {
      return {
        title: `≈${formatPeople(a.value)} residents within ${r} (unreliable here)`,
        description: `The population model estimates ${formatPeople(a.value)} residents within ${r}, but its figures for ${cityName} have known errors, so this is shown for reference only and not used in other observations.`,
        insight_type: "audience", evidence_status: "observed_fact", confidence: "low",
        supporting_metrics: { audience: a.slug, residents_estimate: a.value, reliability: "low" },
        supporting_source_ids: [],
        limitations: coverageNotes.find((n) => n.startsWith("Resident estimates")) ?? "Population estimates for this city are unreliable.",
      };
    }
    const typical = a.baseline ? ` (most locations: ${formatPeople(a.baseline.p25)}–${formatPeople(a.baseline.p75)} within ${r})` : "";
    return {
      title: `≈${formatPeople(a.value)} people live within ${r}`,
      description: `Residents are ${relevance}.` + (a.band ? ` That is ${BAND_WORDS[a.band]} ${cityName}${typical}.` : ""),
      insight_type: "audience", evidence_status: "observed_fact", confidence: "medium",
      supporting_metrics: { audience: a.slug, residents_estimate: a.value, band: a.band, city_baseline: a.baseline },
      supporting_source_ids: [], limitations: POPULATION_SOURCE,
    };
  }
  if (!a.value && a.relevance === "secondary") return null;
  return {
    title: a.value ? `${a.name}: ${a.value} related places within ${r}` : `${a.name}: none mapped within ${r}`,
    description: (a.value ? `Within ${r}: ${listCounts(a.breakdown)}. ` : "") + `${a.name} are ${relevance}.` +
      (a.band ? ` That is ${BAND_WORDS[a.band]} ${cityName}.` : ""),
    insight_type: "audience", evidence_status: "observed_fact", confidence: "medium",
    supporting_metrics: { audience: a.slug, places: a.value, breakdown: a.breakdown, band: a.band, city_baseline: a.baseline },
    supporting_source_ids: [],
    limitations: "Counts of mapped places, not numbers of people; offices and colleges are often under-mapped.",
  };
}

export function buildInsights({ metrics: m, businesses, coverage, categorySlug, categoryName, cityName }: Ctx): Insight[] {
  const out: Insight[] = [];
  const r = radiusLabel(m.radius_m);
  const conf = confidenceFromCoverage(coverage);
  const covLimit = coverage.level === "good" ? null : coverage.notes.find((n) => !n.startsWith("Counts are")) ?? null;
  const direct = businesses.filter((b) => b.relationship === "direct");
  const nDirect = m.counts.direct;
  const cat = categoryName.toLowerCase();
  const t = term(categorySlug, categoryName); // everyday words, for the observations shown in the app

  // 0. Data sufficiency
  if (m.total_mapped_in_radius < 15) {
    out.push({
      title: "Very few mapped businesses in this area",
      description: `Only ${m.total_mapped_in_radius} mapped places of the tracked types are within ${r}. This may be a sparsely built area, or one that open map data covers poorly.`,
      insight_type: "data_quality", evidence_status: "observed_fact", confidence: "high",
      supporting_metrics: { total_mapped_in_radius: m.total_mapped_in_radius },
      supporting_source_ids: [], limitations: "Results here may reflect gaps in mapping rather than a lack of businesses.",
    });
  }

  // 1. Who's around (primary audiences first)
  for (const a of m.audiences) {
    const ins = audienceInsight(a, r, cityName, categoryName, coverage.notes);
    if (ins) out.push(ins);
  }

  // 1b. Who lives here: age mix, building character, premium brands
  const prof = m.resident_profile;
  if (prof) {
    const focus = prof.groups.filter((g) => g.focus);
    const shown = focus.length ? focus : prof.groups.slice(0, 2);
    const pctOf = (x: number) => `${Math.round(x * 100)}%`;
    const local = shown.filter((g) => g.varies);
    const year = prof.year;
    const AGE_SOURCE = year
      ? `WorldPop estimate for ${year}: census age patterns for large areas, updated to match the UN's latest figures for India. Covers at least 1 km around the point.`
      : "Older estimate based on 2011 census age ratios (Meta/CIESIN HRSL). Run this analysis again to get 2026 figures.";
    const est = year ? ` (${year} estimate)` : "";
    if (local.length) {
      out.push({
        title: `Who lives here${est}: ${local.map((g) => `${g.label.toLowerCase()} ${pctOf(g.share)}`).join(", ")}`,
        description: local.map((g) =>
          `${g.label} are about ${pctOf(g.share)} of residents` +
          (g.band && g.city_typical ? ` (${g.band === "typical" ? "typical" : g.band === "low" ? "lower than usual" : "higher than usual"} for ${cityName}, where most areas are ${pctOf(g.city_typical[0])}–${pctOf(g.city_typical[1])})` : "")).join(". ") + ".",
        insight_type: "resident_profile", evidence_status: "observed_fact", confidence: "medium",
        supporting_metrics: { groups: prof.groups },
        supporting_source_ids: [],
        limitations: `${AGE_SOURCE} Nearby spots often look alike.`,
      });
    } else {
      out.push({
        title: `Age mix${est}: about the same as the rest of ${cityName}`,
        description: `Around here, about ${shown.map((g) => `${pctOf(g.share)} of residents are ${g.label.toLowerCase()}`).join(" and ")}. The estimate gives nearly the same age mix across ${cityName}, so it cannot tell this neighbourhood apart from others.`,
        insight_type: "resident_profile", evidence_status: "observed_fact", confidence: "low",
        supporting_metrics: { groups: prof.groups },
        supporting_source_ids: [],
        limitations: `${AGE_SOURCE} To learn who actually lives here, look around at different times or ask local shopkeepers.`,
      });
    }
  }
  const area = m.area_character;
  if (area && area.band) {
    out.push({
      title: `Kind of area: ${area.label.split(":")[0].toLowerCase().replace("the city", cityName)}`,
      description: `${area.label.replace("the city", cityName)}. This mixes how tall buildings are with how closely they cover the ground.`,
      insight_type: "area_character", evidence_status: "observed_fact", confidence: "medium",
      supporting_metrics: { ...area },
      supporting_source_ids: [],
      limitations: "From 2018 satellite-based building data (EC JRC GHS-BUILT-H), compared with the rest of the city. It is not a floor count, and not income data.",
    });
  }
  const pr = m.premium;
  if (pr.count > 0 || pr.band) {
    out.push({
      title: pr.count ? `${pr.count} premium brand outlets within ${r}` : `No premium brands within ${r}`,
      description: (pr.count ? `Including ${pr.brands.slice(0, 5).map((b) => (b.count > 1 ? `${b.name} (${b.count})` : b.name)).join(", ")}.` : "") +
        (pr.band && pr.city_typical ? ` That is ${BAND_WORDS[pr.band]} ${cityName} (most areas: ${pr.city_typical[0]}–${pr.city_typical[1]}).` : ""),
      insight_type: "premium_brands", evidence_status: "observed_fact", confidence: "medium",
      supporting_metrics: { ...pr },
      supporting_source_ids: [], limitations: "Based on a fixed list of premium and mid-premium brands, matched by name in open map data.",
    });
    if (pr.band === "high" || pr.band === "very_high") {
      out.push({
        title: "Signs of higher spending nearby",
        description: `Premium brands usually open where people spend more, so having more of them than most of ${cityName} hints at higher spending power around here. It does not tell you how much your own customers would spend.`,
        insight_type: "premium_pattern", evidence_status: "inferred_pattern", confidence: "low",
        supporting_metrics: { premium_count: pr.count, band: pr.band },
        supporting_source_ids: [], limitations: "A hint only: there is no open income data for neighbourhoods in India.",
      });
    }
  }

  // 2. People per shop
  const pps = m.people_per_shop;
  const residentsPrimary = m.audiences.some((a) => a.slug === "residents" && a.relevance === "primary");
  if (pps.reliable && pps.local !== null && nDirect > 0) {
    out.push({
      title: `≈${formatPeople(pps.local)} residents per mapped competitor`,
      description: `About ${formatPeople(pps.local)} people live within ${r} for each of the ${nDirect} mapped ${cat} businesses.` +
        (pps.city_norm ? ` Across ${cityName} the figure is ≈${formatPeople(pps.city_norm)}.` : ""),
      insight_type: "people_per_shop", evidence_status: "observed_fact", confidence: conf === "high" ? "medium" : "low",
      supporting_metrics: { ...pps, direct: nDirect, residents_estimate: m.residents_estimate },
      supporting_source_ids: [],
      limitations: [
        "Residents only; customers also come from outside the radius, and some residents shop elsewhere.",
        residentsPrimary ? null : `For ${cat}, students, workers or visitors may matter more than residents.`,
        covLimit,
      ].filter(Boolean).join(" "),
    });
    if (pps.ratio_to_city !== null && (pps.ratio_to_city >= 1.5 || pps.ratio_to_city <= 0.67)) {
      const more = pps.ratio_to_city >= 1.5;
      out.push({
        title: more ? "More residents per shop than the city norm" : "Fewer residents per shop than the city norm",
        description: more
          ? `Each mapped competitor here has about ${pps.ratio_to_city.toFixed(1)}× as many residents around it as is usual in ${cityName}. Existing shops may be stretched — or unmapped competitors may fill the gap.`
          : `Each mapped competitor here has about ${Math.round(pps.ratio_to_city * 100)}% of the residents that is usual in ${cityName}. The area is well served for its population, or its shops draw customers from elsewhere.`,
        insight_type: "people_per_shop_pattern", evidence_status: "inferred_pattern", confidence: "low",
        supporting_metrics: { ...pps },
        supporting_source_ids: [], limitations: covLimit ?? "Mapped competitors only; unlisted shops change this ratio.",
      });
    }
  }

  // 3. Competition
  out.push({
    title: nDirect ? `${nDirect} mapped direct competitors within ${r}` : `No mapped direct competitors within ${r}`,
    description: nDirect
      ? `${nDirect} mapped ${cat} businesses are within ${r}; the nearest is ${m.nearest_direct_competitor_m} m away (${m.direct_competitors_per_km2} per km²).`
      : `No ${cat} businesses are mapped within ${r} of this point.`,
    insight_type: "competition", evidence_status: "observed_fact", confidence: conf,
    supporting_metrics: { direct: nDirect, nearest_direct_m: m.nearest_direct_competitor_m, per_km2: m.direct_competitors_per_km2 },
    supporting_source_ids: direct.slice(0, 5).map((b) => b.id),
    limitations: covLimit ?? "Mapped count; some businesses may be missing or closed.",
  });
  const pDirect = position(nDirect, m.baselines.direct);
  if (pDirect) {
    out.push({
      title: `Competition is ${pDirect.band === "typical" ? "typical" : pDirect.band === "low" ? "below typical" : "above typical"} for ${cityName}`,
      description: `${nDirect} direct competitors within ${r} is ${pDirect.text} in ${cityName} (median ${m.baselines.direct!.p50}).`,
      insight_type: "competition_density", evidence_status: "observed_fact", confidence: conf,
      supporting_metrics: { direct: nDirect, city_baseline: m.baselines.direct },
      supporting_source_ids: [], limitations: `Compared with ${m.baselines.direct!.sample_size} sampled business locations in ${cityName}, not random points.`,
    });
  }
  if (m.baselines.indirect || m.counts.indirect) {
    const p = position(m.counts.indirect, m.baselines.indirect);
    const indirectTypes = m.by_place_type.filter((t) => t.relationship === "indirect");
    out.push({
      title: `${m.counts.indirect} indirect competitors`,
      description: `${m.counts.indirect} businesses offering partial substitutes are within ${r}` +
        (m.counts.indirect ? ` (${listCounts(indirectTypes, 3)})` : "") + (p ? `; ${p.text}.` : "."),
      insight_type: "indirect_competition", evidence_status: "observed_fact", confidence: conf,
      supporting_metrics: { indirect: m.counts.indirect, city_baseline: m.baselines.indirect ?? null },
      supporting_source_ids: [], limitations: "Indirect competitors only partly overlap with your offer.",
    });
  }

  // 3b. Chains vs independents
  const ch = m.chains;
  if (ch.competitors_total >= 3) {
    out.push({
      title: ch.chain_competitors
        ? `${ch.chain_competitors} of ${ch.competitors_total} competitors are chains`
        : `All ${ch.competitors_total} mapped competitors appear to be independent`,
      description: ch.chain_competitors
        ? `Chains and brands nearby: ${ch.brands.map((b) => (b.count > 1 ? `${b.name} (${b.count})` : b.name)).join(", ")}. The other ${ch.independent_competitors} appear to be independent businesses.`
        : `No known chain or brand among the ${ch.competitors_total} mapped ${cat} businesses within ${r}.`,
      insight_type: "chains", evidence_status: "observed_fact", confidence: "medium",
      supporting_metrics: { ...ch },
      supporting_source_ids: direct.filter((b) => b.chain_key).slice(0, 5).map((b) => b.id),
      limitations: "Chains are detected from brand tags and names repeated across many locations; some may be missed or misidentified.",
    });
    if (ch.chain_competitors >= 3 && (ch.chain_share ?? 0) >= 0.3) {
      out.push({
        title: "Big brands are already here",
        description: `${ch.chain_competitors} of the ${ch.competitors_total} ${t.many} here belong to a brand. Brands usually study an area before opening, so they probably expect customers here. You would be competing with their prices and offers.`,
        insight_type: "chains_pattern", evidence_status: "inferred_pattern", confidence: "medium",
        supporting_metrics: { chain_share: ch.chain_share, chain_competitors: ch.chain_competitors },
        supporting_source_ids: [], limitations: "A chain's presence says nothing about how well each outlet performs.",
      });
    }
  }

  // 4. Format mix + gaps
  if (m.format_mix.length >= 2) {
    out.push({
      title: "What kind of competitors are here",
      description: `By type: ${listCounts(m.format_mix, 5)}.`,
      insight_type: "format_mix", evidence_status: "observed_fact", confidence: conf,
      supporting_metrics: { format_mix: m.format_mix.slice(0, 8) },
      supporting_source_ids: [], limitations: "Types come from the source data's categories, which are sometimes wrong for individual businesses.",
    });
  }
  if (m.format_gaps.length) {
    out.push({
      title: `Not many of these here: ${m.format_gaps.map((g) => g.label.toLowerCase()).join(", ")}`,
      description: `They are more common in the rest of ${cityName}. That could be a gap you can fill, or people here may simply not want them. Ask around first.`,
      insight_type: "format_gap_hypothesis", evidence_status: "hypothesis", confidence: "low",
      supporting_metrics: { format_gaps: m.format_gaps },
      supporting_source_ids: [], limitations: VALIDATE,
    });
  }

  // 5. What draws people: complementary businesses (+ cluster)
  const pComp = position(m.counts.complementary, m.baselines.complementary);
  const compTypes = m.by_place_type.filter((t) => t.relationship === "complementary");
  out.push({
    title: `${m.counts.complementary} complementary businesses nearby`,
    description: m.counts.complementary
      ? `Within ${r}: ${listCounts(compTypes, 3)}.` + (pComp ? ` This is ${pComp.text}.` : "")
      : `No complementary businesses are mapped within ${r}.`,
    insight_type: "complementary", evidence_status: "observed_fact", confidence: conf,
    supporting_metrics: { complementary: m.counts.complementary, city_baseline: m.baselines.complementary ?? null },
    supporting_source_ids: [], limitations: null,
  });
  if (pComp && (pComp.band === "high" || pComp.band === "very_high")) {
    out.push({
      title: "Lots of places that can bring you customers",
      description: `There are more helpful neighbours here than in most of ${cityName}: ${compTypes.slice(0, 3).map((x) => x.label.toLowerCase()).join(", ")}. People visiting them may stop by.`,
      insight_type: "complementary_cluster", evidence_status: "inferred_pattern", confidence: "medium",
      supporting_metrics: { complementary: m.counts.complementary, city_baseline: m.baselines.complementary },
      supporting_source_ids: [], limitations: "Footfall is not measured; this is inferred from business mix only.",
    });
  }

  // 6. Spatial patterns
  if (nDirect >= 6) {
    const inner = direct.filter((b) => b.distance_m <= m.radius_m / 2).length;
    const share = inner / nDirect; // inner circle is 25% of the area
    if (share >= 0.5 || share <= 0.1) {
      out.push({
        title: share >= 0.5 ? `Most ${t.many} are very close to your spot` : `Most ${t.many} are further away`,
        description: share >= 0.5
          ? `${inner} of ${nDirect} are within ${radiusLabel(m.radius_m / 2)}. People may already come here to compare shops.`
          : `Only ${inner} of ${nDirect} are within ${radiusLabel(m.radius_m / 2)} of you, so you would be the closest choice for people nearby.`,
        insight_type: "spatial_pattern", evidence_status: "inferred_pattern", confidence: conf,
        supporting_metrics: { inner_count: inner, total: nDirect, inner_radius_m: m.radius_m / 2 },
        supporting_source_ids: [], limitations: null,
      });
    }
  }
  if (m.nearest_direct_competitor_m !== null && m.nearest_direct_competitor_m < 100) {
    out.push({
      title: `There's a ${t.one} almost next door`,
      description: `The closest is only ${m.nearest_direct_competitor_m} m away. People walking past will probably see both of you.`,
      insight_type: "proximity", evidence_status: "inferred_pattern", confidence: conf,
      supporting_metrics: { nearest_direct_m: m.nearest_direct_competitor_m },
      supporting_source_ids: direct.slice(0, 1).map((b) => b.id), limitations: "Map positions can be off by tens of metres.",
    });
  }

  // 7. Hypotheses — demand signal = primary audiences (residents only if reliable)
  const primary = m.audiences.filter((a) => a.relevance === "primary" && a.reliable && a.band);
  const demandBands = primary.map((a) => a.band!);
  const demandOk = demandBands.length ? demandBands.some((b) => b !== "low") : true;
  if ((pDirect?.band === "low" || nDirect === 0) && demandOk && m.total_mapped_in_radius >= 15) {
    out.push({
      title: "Possibly underserved — or under-mapped",
      description: `Fewer mapped competitors than most of ${cityName}, while ${primary.length ? primary.map((a) => a.name.toLowerCase()).join(" and ") + " nearby are not below typical" : "the surroundings look comparable to elsewhere"}. This could point to an underserved area, but it could equally mean competitors exist and are not mapped, or that demand is weaker than these numbers suggest.`,
      insight_type: "opportunity_hypothesis", evidence_status: "hypothesis", confidence: "low",
      supporting_metrics: { direct: nDirect, direct_baseline: m.baselines.direct ?? null, audiences: primary.map((a) => ({ slug: a.slug, band: a.band })) },
      supporting_source_ids: [], limitations: [covLimit, VALIDATE].filter(Boolean).join(" "),
    });
  }
  if (pDirect?.band === "very_high") {
    out.push({
      title: `One of the busiest areas in ${cityName} for this`,
      description: `About 9 in 10 places have fewer ${t.many} than here. It may be too crowded, or it may be where people go for this. Our data can't tell which, so visit at a busy hour.`,
      insight_type: "saturation_hypothesis", evidence_status: "hypothesis", confidence: "low",
      supporting_metrics: { direct: nDirect, direct_baseline: m.baselines.direct },
      supporting_source_ids: [], limitations: VALIDATE,
    });
  }

  return out;
}
