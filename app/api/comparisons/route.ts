import { compareLocations } from "@/lib/analysis/compare";
import { errorResponse, readJson } from "@/lib/http";
import { badRequest, ComparisonInput } from "@/lib/validation";

// POST /api/comparisons { city, category, radius, locations: [{ lat, lng, label? }, ...] }  (2–3 locations)
export async function POST(request: Request) {
  const json = await readJson(request);
  if (!json.ok) return json.response;
  const parsed = ComparisonInput.safeParse(json.body);
  if (!parsed.success) return badRequest(parsed.error);
  try {
    return Response.json(await compareLocations(parsed.data), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
