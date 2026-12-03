import { z } from "zod";
import { supabaseServer } from "@/lib/supabase";
import { errorResponse } from "@/lib/http";
import { badRequest, slug } from "@/lib/validation";

const Query = z.object({
  city: slug,
  q: z.string().trim().min(2).max(60),
  limit: z.coerce.number().int().min(1).max(25).default(10),
});

// GET /api/locations/search?city=pune&q=koth
// Localities first (Overture divisions / OSM), then matching landmark businesses.
export async function GET(request: Request) {
  const parsed = Query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return badRequest(parsed.error);
  const { city, q, limit } = parsed.data;
  const { data, error } = await supabaseServer().rpc("search_locations", { p_city_slug: city, p_q: q, p_limit: limit });
  if (error) return errorResponse(error);
  return Response.json({ results: data });
}
