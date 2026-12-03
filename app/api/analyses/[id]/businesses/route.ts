import { z } from "zod";
import { supabaseServer } from "@/lib/supabase";
import { getAnalysis } from "@/lib/analysis/store";
import type { SnapshotBusiness } from "@/lib/analysis/types";
import { errorResponse, Id, notFound } from "@/lib/http";
import { badRequest } from "@/lib/validation";

const Query = z.object({
  relationship: z.enum(["direct", "indirect", "complementary", "demand_indicator"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(200).default(50),
});

// GET /api/analyses/:id/businesses?relationship=direct&page=1&page_size=50
// Re-reads current data for the analysis's point and radius, paginated.
export async function GET(request: Request, ctx: RouteContext<"/api/analyses/[id]/businesses">) {
  const { id } = await ctx.params;
  if (!Id.safeParse(id).success) return notFound("Analysis not found");
  const parsed = Query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return badRequest(parsed.error);
  try {
    const a = await getAnalysis(id);
    if (!a) return notFound("Analysis not found");
    const p = a.parameters as { category: string; lat: number; lng: number; radius: number; dataset_release?: string };
    const { data, error } = await supabaseServer().rpc("area_snapshot", {
      p_lat: p.lat, p_lng: p.lng, p_radius_m: p.radius, p_category_slug: p.category,
    });
    if (error) throw error;
    let list = (data as { businesses: SnapshotBusiness[] }).businesses;
    if (parsed.data.relationship) list = list.filter((b) => b.relationship === parsed.data.relationship);
    const { page, page_size } = parsed.data;
    return Response.json({
      analysis_id: id,
      total: list.length,
      page,
      page_size,
      total_pages: Math.max(1, Math.ceil(list.length / page_size)),
      businesses: list.slice((page - 1) * page_size, page * page_size),
      note: `Listed from current data; the analysis was computed on dataset release ${p.dataset_release ?? "unknown"}.`,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
