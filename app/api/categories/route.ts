import { supabaseServer } from "@/lib/supabase";

export async function GET() {
  const { data, error } = await supabaseServer()
    .from("business_categories")
    .select("slug, name, description")
    .order("sort_order");
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ categories: data });
}
