// MapLibre v6 runs rendering in a Web Worker loaded from a separate file, which the
// bundler doesn't emit. Copy it to /public so it's served at /maplibre/maplibre-gl-worker.mjs.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const src = path.join(path.dirname(require.resolve("maplibre-gl/package.json")), "dist", "maplibre-gl-worker.mjs");
const dest = path.join(process.cwd(), "public", "maplibre", "maplibre-gl-worker.mjs");
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.copyFileSync(src, dest);
console.log("copied maplibre worker -> public/maplibre/");
