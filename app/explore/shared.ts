import type { AreaAnalysis } from "@/lib/analysis/engine";
import type { Relationship, SnapshotBusiness } from "@/lib/analysis/types";

export type Result = AreaAnalysis & { query_ms: number };
export type Biz = SnapshotBusiness;
export type Rel = Relationship;
export type Point = { lat: number; lng: number };
export type City = { slug: string; name: string; state?: string; lat: number; lng: number; xmin: number; ymin: number; xmax: number; ymax: number };
/** Everything a shared link restores. */
export type View = { city: string; category: string; radius: number; point: Point | null };
/** A business highlighted on both map and list; `from` is the side the user acted on. */
export type Focus = { biz: Biz; from: "map" | "list" };

/** One suggested area (see worker/src/compute-areas.ts). */
export type Pick = Point & { name: string; demand: number; shops: number; typical_shops: number };
export type Areas = {
  city: string; category: string; radius_m: number;
  /** What "people" is measured by: residents, or places that bring people. */
  basis: "residents" | "places"; basis_audiences: string[];
  grid: { lat0: number; lng0: number; dlat: number; dlng: number };
  /** [row, column, level]: 0 = not enough data, 1 (fewest) to 4 (most) people per shop. */
  cells: [number, number, number][];
  picks: Pick[];
};

export const DEFAULT_VIEW: View = { city: "pune", category: "pharmacy", radius: 1000, point: null };

/** Query string used for both the page URL and /api/explore, so a link always matches its result. */
export function viewQuery({ city, category, radius, point }: View) {
  const qs = new URLSearchParams({ city, category, radius: String(radius) });
  if (point) {
    qs.set("lat", point.lat.toFixed(6));
    qs.set("lng", point.lng.toFixed(6));
  }
  return qs.toString();
}

export function cityAt(cities: City[], p: Point) {
  return cities.find((c) => p.lng >= c.xmin && p.lng <= c.xmax && p.lat >= c.ymin && p.lat <= c.ymax);
}

// Muted, earthy marker colours (kept distinguishable from each other on the map).
// "direct" is labelled with the business itself ("Pharmacies") where a category is known.
export const REL: Record<Rel, { label: string; hint: string; color: string }> = {
  direct: { label: "Shops like yours", hint: "They sell what you would sell", color: "#c7705f" },
  indirect: { label: "Similar shops", hint: "They sell some of the same things", color: "#d3a356" },
  complementary: { label: "Can bring customers", hint: "People going here may also need you", color: "#6f92b5" },
  demand_indicator: { label: "Homes, schools, offices", hint: "Where people live, study and work", color: "#7ea283" },
};

// One hue, light to dark: darker = more people per shop. Index 0 (no data) is drawn as stripes.
export const HEAT = ["", "#cfa356", "#b27a30", "#8a5520", "#5a3312"];

const TYPE_WORDS: Record<string, string> = { possible_residential: "housing society or landmark", demand_indicator: "place" };
export const humanType = (slug: string) => TYPE_WORDS[slug] ?? slug.replace(/_/g, " ");
