import { z } from "zod";

export const slug = z.string().regex(/^[a-z0-9-]+$/, "must be a slug like 'pune'");
export const radius = z.coerce.number().pipe(
  z.union([z.literal(500), z.literal(1000), z.literal(2000)], { error: "radius must be 500, 1000 or 2000" }),
);
export const lat = z.coerce.number().min(-90).max(90);
export const lng = z.coerce.number().min(-180).max(180);

export const AnalysisInput = z.object({ city: slug, category: slug, lat, lng, radius });
export type AnalysisInput = z.infer<typeof AnalysisInput>;

export const ComparisonInput = z.object({
  city: slug,
  category: slug,
  radius,
  locations: z.array(z.object({ lat, lng, label: z.string().trim().min(1).max(60).optional() })).min(2).max(3),
});
export type ComparisonInput = z.infer<typeof ComparisonInput>;

export function badRequest(error: z.ZodError) {
  return Response.json({ error: "Invalid input", issues: z.flattenError(error).fieldErrors }, { status: 400 });
}
