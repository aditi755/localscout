import { after } from "next/server";
import { createAnalysis, processAnalysis } from "@/lib/analysis/store";
import { errorResponse, readJson } from "@/lib/http";
import { AnalysisInput, badRequest } from "@/lib/validation";

// POST /api/analyses  { city, category, lat, lng, radius }
// Creates a pending analysis and processes it after the response is sent.
// Poll GET /api/analyses/:id until status is "completed" or "failed".
export async function POST(request: Request) {
  const json = await readJson(request);
  if (!json.ok) return json.response;
  const parsed = AnalysisInput.safeParse(json.body);
  if (!parsed.success) return badRequest(parsed.error);
  try {
    const analysis = await createAnalysis(parsed.data);
    after(() => processAnalysis(analysis.id));
    return Response.json({ ...analysis, url: `/api/analyses/${analysis.id}` }, { status: 202 });
  } catch (e) {
    return errorResponse(e);
  }
}
