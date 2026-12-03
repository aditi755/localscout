import { z } from "zod";
import { supabaseServer } from "@/lib/supabase";
import { getCoverage } from "@/lib/analysis/coverage";
import { errorResponse, notFound } from "@/lib/http";
import { badRequest, slug } from "@/lib/validation";

const Query = z.object({ city: slug, category: slug.optional() });

// GET /api/coverage?city=pune[&category=pharmacy]
// With a category: that category's coverage. Without: one entry per category.
export async function GET(request: Request) {
  const parsed = Query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return badRequest(parsed.error);
  try {
    const db = supabaseServer();
    const { data: city, error } = await db.from("cities").select("id, slug, name, last_data_refresh").eq("slug", parsed.data.city).maybeSingle();
    if (error) throw error;
    if (!city) return notFound(`Unknown or disabled city '${parsed.data.city}'`);

    let q = db.from("business_categories").select("id, slug, name").order("sort_order");
    if (parsed.data.category) q = q.eq("slug", parsed.data.category);
    const { data: cats, error: catError } = await q;
    if (catError) throw catError;
    if (!cats.length) return notFound(`Unknown category '${parsed.data.category}'`);

    const rows = await Promise.all(cats.map(async (c) => ({
      category: { slug: c.slug, name: c.name },
      ...(await getCoverage(db, city.id, c.id, city.last_data_refresh)),
    })));
    return Response.json({ city: { slug: city.slug, name: city.name }, coverage: parsed.data.category ? rows[0] : rows });
  } catch (e) {
    return errorResponse(e);
  }
}
