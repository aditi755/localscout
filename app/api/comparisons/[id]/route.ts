import { getComparison } from "@/lib/analysis/compare";
import { errorResponse, Id, notFound } from "@/lib/http";

// GET /api/comparisons/:id
export async function GET(_req: Request, ctx: RouteContext<"/api/comparisons/[id]">) {
  const { id } = await ctx.params;
  if (!Id.safeParse(id).success) return notFound("Comparison not found");
  try {
    const c = await getComparison(id);
    return c ? Response.json(c) : notFound("Comparison not found");
  } catch (e) {
    return errorResponse(e);
  }
}
