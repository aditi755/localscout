import { getAnalysis, getAnalysisMetrics } from "@/lib/analysis/store";
import { errorResponse, Id, notFound } from "@/lib/http";

// GET /api/analyses/:id/metrics
export async function GET(_req: Request, ctx: RouteContext<"/api/analyses/[id]/metrics">) {
  const { id } = await ctx.params;
  if (!Id.safeParse(id).success) return notFound("Analysis not found");
  try {
    const a = await getAnalysis(id);
    if (!a) return notFound("Analysis not found");
    if (a.status !== "completed") return Response.json({ status: a.status, error: a.error }, { status: 409 });
    const m = await getAnalysisMetrics(id);
    return Response.json({ analysis_id: id, summary: m.summary, rows: m.rows });
  } catch (e) {
    return errorResponse(e);
  }
}
