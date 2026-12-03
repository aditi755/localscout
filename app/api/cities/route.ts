import { supabaseServer } from "@/lib/supabase";

export async function GET() {
  const { data, error } = await supabaseServer().from("cities_public").select("*").order("name");
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ cities: data });
}
