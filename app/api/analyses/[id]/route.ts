import { getAnalysis, getAnalysisInsights, getAnalysisMetrics } from "@/lib/analysis/store";
import { errorResponse, Id, notFound } from "@/lib/http";

// GET /api/analyses/:id — status, plus metrics and insights once completed.
export async function GET(_req: Request, ctx: RouteContext<"/api/analyses/[id]">) {
  const { id } = await ctx.params;
  if (!Id.safeParse(id).success) return notFound("Analysis not found");
  try {
    const a = await getAnalysis(id);
    if (!a) return notFound("Analysis not found");
    if (a.status !== "completed") return Response.json(a);
    const [metrics, insights] = await Promise.all([getAnalysisMetrics(id), getAnalysisInsights(id)]);
    return Response.json({ ...a, metrics: metrics.summary, insights });
  } catch (e) {
    return errorResponse(e);
  }
}
