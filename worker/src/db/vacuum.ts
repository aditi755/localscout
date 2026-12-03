// Reclaim space after re-imports (rewrites tables; brief lock).
import { sql } from "./sql.ts";
for (const t of ["source_records", "businesses", "coverage_stats", "dataset_imports"]) await sql.unsafe(`vacuum full analyze ${t}`);
console.log("vacuumed");
await sql.end();
