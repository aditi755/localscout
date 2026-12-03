import postgres from "postgres";
import { requireEnv } from "../env.ts";

export const sql = postgres(requireEnv("SUPABASE_DB_URL"), {
  ssl: "require",
  max: 4,
  onnotice: () => {},
  prepare: false, // required for Supabase's pooler
});
