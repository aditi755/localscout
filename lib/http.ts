import { z } from "zod";
import { AnalysisError } from "@/lib/analysis/types";

export function errorResponse(e: unknown) {
  if (e instanceof AnalysisError) return Response.json({ error: e.message }, { status: e.status });
  console.error(e);
  return Response.json({ error: "Internal error" }, { status: 500 });
}

export const Id = z.uuid();

export function notFound(what = "Not found") {
  return Response.json({ error: what }, { status: 404 });
}

export async function readJson(request: Request): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  try {
    return { ok: true, body: await request.json() };
  } catch {
    return { ok: false, response: Response.json({ error: "Body must be JSON" }, { status: 400 }) };
  }
}
