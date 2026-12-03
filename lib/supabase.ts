import "server-only";
import { createClient } from "@supabase/supabase-js";

// Server-side client using the publishable key: read-only access governed by RLS.
// The secret key is never used by the web app.
export function supabaseServer() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase env vars missing (see .env.local)");
  return createClient(url, key, { auth: { persistSession: false } });
}
