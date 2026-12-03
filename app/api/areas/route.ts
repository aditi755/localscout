import { z } from "zod";
import { errorResponse, notFound } from "@/lib/http";
import { supabaseServer } from "@/lib/supabase";
import { badRequest, slug } from "@/lib/validation";

const Query = z.object({ city: slug, category: slug });

// GET /api/areas?city=pune&category=pharmacy
// Precomputed "where should I look?" grid and up to 5 suggested areas (worker: npm run areas).
export async function GET(request: Request) {
  const parsed = Query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return badRequest(parsed.error);
  const { data, error } = await supabaseServer()
    .from("area_grids")
    .select("radius_m, basis, basis_audiences, grid, cells, picks, cities!inner(slug), business_categories!inner(slug)")
    .eq("cities.slug", parsed.data.city)
    .eq("business_categories.slug", parsed.data.category)
    .maybeSingle();
  if (error) return errorResponse(error);
  if (!data) return notFound("No area suggestions for this city yet");
  const { radius_m, basis, basis_audiences, grid, cells, picks } = data;
  return Response.json(
    { ...parsed.data, radius_m, basis, basis_audiences, grid, cells, picks },
    { headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
