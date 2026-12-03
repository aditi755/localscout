// City config lives in the `cities` table (Supabase). This module only loads it.
import { sql } from "../db/sql.ts";

export type BBox = { xmin: number; ymin: number; xmax: number; ymax: number };
export type City = { id: string; slug: string; name: string; bbox: BBox };

export async function getCity(slug: string): Promise<City> {
  const [c] = await sql`
    select id, slug, name, st_xmin(bbox) xmin, st_ymin(bbox) ymin, st_xmax(bbox) xmax, st_ymax(bbox) ymax
    from cities where slug = ${slug}`;
  if (!c) throw new Error(`City '${slug}' not found in cities table`);
  return { id: c.id, slug: c.slug, name: c.name, bbox: { xmin: c.xmin, ymin: c.ymin, xmax: c.xmax, ymax: c.ymax } };
}
