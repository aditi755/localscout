import { analyseArea } from "@/lib/analysis/engine";
import { errorResponse } from "@/lib/http";
import { AnalysisInput, badRequest } from "@/lib/validation";

// GET /api/explore?city=pune&category=pharmacy&lat=18.5074&lng=73.8077&radius=1000
// Live, unsaved analysis (used by the map explorer). POST /api/analyses saves one.
export async function GET(request: Request) {
  const parsed = AnalysisInput.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return badRequest(parsed.error);
  try {
    const t0 = performance.now();
    const result = await analyseArea(parsed.data);
    return Response.json({ ...result, query_ms: Math.round(performance.now() - t0) });
  } catch (e) {
    return errorResponse(e);
  }
}
