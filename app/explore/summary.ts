// Turns the computed metrics into what a first-time shop owner reads: one headline, a few plain rows,
// and things to check in person. Uses the same city baselines and thresholds as the observations in
// lib/analysis/insights.ts. Deliberately no score and no "good location" verdict.
import { position, radiusLabel } from "@/lib/analysis/insights";
import type { Band, Baseline } from "@/lib/analysis/types";
import { AUDIENCE_PLACES, term, walkMinutes } from "@/lib/plain";
import type { Result } from "./shared";

/** Text with numbers kept separate so the UI can animate them. */
export type Part = string | { n: number; approx?: boolean };
export type Row = {
  key: string;
  parts: Part[];
  note?: string;
  /** 0–1 along a fewer / normal / more scale. */
  meter?: number;
  compare?: { here: number; city: number; cityName: string };
};
export type Summary = { headline: string; meaning: string; rows: Row[]; caution: string };

type Level = "low" | "normal" | "high";
const LEVEL: Record<Band, Level> = { low: "low", typical: "normal", high: "high", very_high: "high" };
const bandNote = (band: Band, city: string) => ({
  low: `Fewer than most of ${city}`,
  typical: `About normal for ${city}`,
  high: `More than most of ${city}`,
  very_high: `Far more than most of ${city}`,
})[band];

/** Where a value sits on the fewer / normal / more scale; each third is one band. */
function meterAt(v: number, b: Baseline) {
  if (v < b.p25) return v / b.p25 / 3;
  if (v <= b.p75) return 1 / 3 + (b.p75 > b.p25 ? (v - b.p25) / (b.p75 - b.p25) / 3 : 1 / 6);
  return 2 / 3 + Math.min(1, (v - b.p75) / (2 * Math.max(b.p90 - b.p75, 1))) / 3;
}

export function buildSummary(r: Result): Summary {
  const { metrics: m, city, category, coverage } = r;
  const t = term(category.slug, category.name);
  const n = m.counts.direct;
  const within = `within ${radiusLabel(m.radius_m)}`;
  const rows: Row[] = [];

  // 1. Shops like yours
  const base = m.baselines.direct;
  const pos = position(n, base);
  const near = m.nearest_direct_competitor_m;
  rows.push({
    key: "shops",
    parts: n ? [{ n }, ` ${n === 1 ? t.one : t.many} ${within}`] : [`No ${t.many} that we know of ${within}`],
    note: [pos && bandNote(pos.band, city.name), near !== null && `closest is ${near} m away`].filter(Boolean).join(" · "),
    meter: pos && base ? meterAt(n, base) : undefined,
  });

  // 2. The people who matter most for this business
  const people = m.audiences.filter((a) => a.relevance === "primary" && a.reliable && a.value !== null);
  for (const a of people) {
    const places = AUDIENCE_PLACES[a.slug] ?? "related places";
    rows.push({
      key: a.slug,
      parts: a.unit === "people" ? ["About ", { n: a.value!, approx: true }, " people live here"] : a.value ? [{ n: a.value }, ` ${places} nearby`] : [`No ${places.replace(" and ", " or ")} that we know of nearby`],
      note: a.band ? bandNote(a.band, city.name) : undefined,
      meter: a.band && a.baseline ? meterAt(a.value!, a.baseline) : undefined,
    });
  }
  const scores: number[] = people.flatMap((a) => (a.band ? [{ low: -1, normal: 0, high: 1 }[LEVEL[a.band]]] : []));
  const avg = scores.length ? scores.reduce((x, y) => x + y, 0) / scores.length : null;
  const peopleLevel: Level | null = avg === null ? null : avg < -0.5 ? "low" : avg > 0.5 ? "high" : "normal";

  // 3. People per shop: only where residents are a main audience and the estimate can be trusted
  const pps = m.people_per_shop;
  const usesResidents = m.audiences.some((a) => a.slug === "residents" && a.relevance === "primary");
  const hasRatio = usesResidents && pps.reliable && pps.local !== null && pps.city_norm !== null && pps.ratio_to_city !== null;
  if (hasRatio) {
    rows.push({
      key: "per-shop",
      parts: ["About ", { n: pps.local!, approx: true }, ` people for each ${t.one}`],
      compare: { here: pps.local!, city: pps.city_norm!, cityName: city.name },
    });
  }

  const shops: Level | null = n === 0 ? "low" : pos ? LEVEL[pos.band] : null;
  const caution = coverage.level === "good"
    ? "Some shops may be missing from our data, or may have closed."
    : `Many small ${t.many} aren't listed online, so there are probably more than we show.`;
  return { ...headline(), rows, caution };

  function headline(): Pick<Summary, "headline" | "meaning"> {
    const visit = "Go and see why before you decide.";
    if (coverage.local_warning) return { headline: "We don't know enough about this spot", meaning: "Very few places here are in our data. Try a wider circle, or go and look." };
    if (shops === "low" && peopleLevel === "low") return { headline: `Not many ${t.many}, but not many people either`, meaning: "There may not be enough customers close by." };
    if (hasRatio && pps.ratio_to_city! >= 1.5) {
      return { headline: `More people for each ${t.one} than usual`, meaning: `There could be room for one more, or some shops may be missing from our data. ${visit}` };
    }
    if (hasRatio && pps.ratio_to_city! <= 0.67) {
      return { headline: `Already plenty of ${t.many} for the people living here`, meaning: "You would need something different to offer, or customers who come from outside the area." };
    }
    if (shops === "high") {
      return peopleLevel === "high"
        ? { headline: `A busy area, with lots of ${t.many}`, meaning: "Plenty of people come here, and plenty of shops want them. Think about what would make yours stand out." }
        : { headline: `Lots of ${t.many} here already`, meaning: "It could be a place people come to for this, or just crowded. Visit at a busy hour to find out." };
    }
    if (shops === "low") {
      return { headline: `Fewer ${t.many} than usual`, meaning: peopleLevel ? `There are enough people around to take a closer look. ${visit}` : visit };
    }
    if (shops === "normal" && peopleLevel === "high") return { headline: `Lots of people, and a normal number of ${t.many}`, meaning: "Worth a closer look." };
    if (shops === "normal" && peopleLevel === "low") return { headline: `A normal number of ${t.many}, but fewer people than usual`, meaning: "Check that enough customers pass by." };
    return { headline: `A fairly normal area for ${t.many}`, meaning: "Nothing stands out in the numbers, so the exact street, the rent and your offer matter most." };
  }
}

/** Things only a visit can answer, made specific to this spot. */
export function buildChecklist(r: Result): string[] {
  const t = term(r.category.slug, r.category.name);
  const nearest = r.businesses.filter((b) => b.relationship === "direct").sort((a, b) => a.distance_m - b.distance_m)[0];
  return [
    nearest
      ? `Visit ${nearest.name}, about ${walkMinutes(nearest.distance_m)} min walk away, at a busy hour. Is it crowded?`
      : `Walk the nearby streets and look for ${t.many} we may have missed.`,
    "Stand at your spot for 15 minutes in the morning and again in the evening. Count the people passing.",
    "Ask two shop owners nearby about rent, parking and their slow months.",
    `Ask the municipal office which licences you need. For a ${t.one} this often includes ${t.licence}.`,
  ];
}
