import "server-only";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServer } from "@/lib/supabase";
import type { AnalysisInput } from "@/lib/validation";
import { analyseArea } from "./engine";
import { metricsToRows, rowsToMetrics } from "./metrics";
import { AnalysisError } from "./types";

/** Create a pending analysis row. Validates city/category exist first. */
export async function createAnalysis(input: AnalysisInput) {
  const pub = supabaseServer();
  const [city, cat] = await Promise.all([
    pub.from("cities").select("id").eq("slug", input.city).maybeSingle(),
    pub.from("business_categories").select("id").eq("slug", input.category).maybeSingle(),
  ]);
  if (city.error) throw city.error;
  if (cat.error) throw cat.error;
  if (!city.data) throw new AnalysisError(`Unknown or disabled city '${input.city}'`, 404);
  if (!cat.data) throw new AnalysisError(`Unknown category '${input.category}'`, 404);

  const { data, error } = await supabaseAdmin().from("analyses").insert({
    city_id: city.data.id,
    business_category_id: cat.data.id,
    centre_point: `SRID=4326;POINT(${input.lng} ${input.lat})`,
    radius_metres: input.radius,
    parameters: { city: input.city, category: input.category, lat: input.lat, lng: input.lng, radius: input.radius },
    status: "pending",
  }).select("id, status, created_at").single();
  if (error) throw error;
  return data;
}

/**
 * Run a pending analysis and store its metrics + insights.
 * Called after the HTTP response (next/server `after`); later this is what an Inngest function calls.
 */
export async function processAnalysis(id: string) {
  const db = supabaseAdmin();
  const { data: row, error } = await db.from("analyses")
    .update({ status: "processing" }).eq("id", id).eq("status", "pending")
    .select("id, parameters").maybeSingle();
  if (error) throw error;
  if (!row) return; // already picked up or not pending

  try {
    const p = row.parameters as { city: string; category: string; lat: number; lng: number; radius: number };
    const result = await analyseArea(p);

    const metricRows = metricsToRows(result.metrics).map((r) => ({ ...r, analysis_id: id }));
    const insightRows = result.insights.map((i) => ({ ...i, analysis_id: id }));
    const [m, ins] = await Promise.all([
      db.from("analysis_metrics").insert(metricRows),
      db.from("analysis_insights").insert(insightRows),
    ]);
    if (m.error) throw m.error;
    if (ins.error) throw ins.error;

    const done = await db.from("analyses").update({
      status: "completed",
      completed_at: new Date().toISOString(),
      parameters: { ...p, dataset_release: result.coverage.dataset_release, coverage: result.coverage },
    }).eq("id", id);
    if (done.error) throw done.error;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await db.from("analyses").update({ status: "failed", error: message.slice(0, 500), completed_at: new Date().toISOString() }).eq("id", id);
  }
}

export async function getAnalysis(id: string) {
  const db = supabaseAdmin();
  const { data: a, error } = await db.from("analyses")
    .select("id, status, error, parameters, radius_metres, created_at, completed_at, cities(slug, name), business_categories(slug, name)")
    .eq("id", id).maybeSingle();
  if (error) throw error;
  return a;
}

export async function getAnalysisMetrics(id: string) {
  const { data, error } = await supabaseAdmin().from("analysis_metrics")
    .select("metric_name, metric_value, metadata").eq("analysis_id", id);
  if (error) throw error;
  return { rows: data, summary: rowsToMetrics(data) };
}

export async function getAnalysisInsights(id: string) {
  const { data, error } = await supabaseAdmin().from("analysis_insights")
    .select("id, title, description, insight_type, evidence_status, confidence, supporting_metrics, supporting_source_ids, limitations")
    .eq("analysis_id", id).order("created_at");
  if (error) throw error;
  return data;
}
