import { getAnalysis, getAnalysisInsights } from "@/lib/analysis/store";
import { errorResponse, Id, notFound } from "@/lib/http";

// GET /api/analyses/:id/insights — rule-based observations with evidence status.
export async function GET(_req: Request, ctx: RouteContext<"/api/analyses/[id]/insights">) {
  const { id } = await ctx.params;
  if (!Id.safeParse(id).success) return notFound("Analysis not found");
  try {
    const a = await getAnalysis(id);
    if (!a) return notFound("Analysis not found");
    if (a.status !== "completed") return Response.json({ status: a.status, error: a.error }, { status: 409 });
    return Response.json({ analysis_id: id, insights: await getAnalysisInsights(id) });
  } catch (e) {
    return errorResponse(e);
  }
}
