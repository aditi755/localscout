// Probe the Ola Maps Places API around one point to see what it can count.
// Run:  node --env-file=.env.local scripts/ola-probe.mjs [lat] [lng] [outFile]
// Needs OLA_MAPS_API_KEY in .env.local. The key is never printed.
import { writeFileSync } from "node:fs";

const KEY = process.env.OLA_MAPS_API_KEY;
if (!KEY) {
  console.error("OLA_MAPS_API_KEY is not set in .env.local");
  process.exit(1);
}

const LAT = Number(process.argv[2] ?? 18.505099);
const LNG = Number(process.argv[3] ?? 73.812534);
const OUT = process.argv[4] ?? "ola-probe-results.json";
const BASE = "https://api.olamaps.io/places/v1";
const HEADERS = { Origin: "http://localhost:3000", Referer: "http://localhost:3000/", "X-Request-Id": "localscout-probe" };

function metres(lat1, lng1, lat2, lng2) {
  const R = 6371000, rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

// Find the list of places in an unknown response shape.
function placesOf(body) {
  if (!body || typeof body !== "object") return [];
  for (const k of ["predictions", "results", "places", "data"]) if (Array.isArray(body[k])) return body[k];
  const arr = Object.values(body).find(Array.isArray);
  return arr ?? [];
}

function locOf(p) {
  const l = p?.geometry?.location ?? p?.location ?? p;
  const lat = Number(l?.lat ?? l?.latitude), lng = Number(l?.lng ?? l?.lon ?? l?.longitude);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

const raw = [];
async function call(label, path, params) {
  const qs = new URLSearchParams({ ...params, api_key: KEY });
  let status, body;
  try {
    const res = await fetch(`${BASE}/${path}?${qs}`, { headers: HEADERS });
    status = res.status;
    const text = await res.text();
    try { body = JSON.parse(text); } catch { body = text.slice(0, 300); }
  } catch (e) {
    status = "fetch-error"; body = String(e);
  }
  const places = placesOf(body);
  const dists = places.map(locOf).filter(Boolean).map((l) => metres(LAT, LNG, l.lat, l.lng));
  const within1k = dists.filter((d) => d <= 1000).length;
  const maxD = dists.length ? Math.max(...dists) : "-";
  const names = places.slice(0, 4).map((p) => p.name ?? p.description ?? p.structured_formatting?.main_text ?? "?");
  console.log(`${String(status).padEnd(4)} ${label.padEnd(42)} results=${String(places.length).padEnd(3)} <=1km=${String(within1k).padEnd(3)} farthest=${maxD}m  ${names.join(" | ")}`);
  if (typeof status === "number" && status >= 400) console.log("      error:", JSON.stringify(body).slice(0, 200));
  raw.push({ label, path, params, status, body });
}

const loc = `${LAT},${LNG}`;
console.log(`Probing Ola Maps around ${loc}\n`);

// 1. Does radius / limit change anything?
await call("nearby restaurant (no radius/limit)", "nearbysearch", { location: loc, types: "restaurant", layers: "venue" });
await call("nearby restaurant radius=1000 limit=50", "nearbysearch", { location: loc, types: "restaurant", layers: "venue", radius: "1000", limit: "50" });
await call("nearby restaurant radius=1000 limit=100", "nearbysearch", { location: loc, types: "restaurant", layers: "venue", radius: "1000", limit: "100" });

// 2. Which category names work?
const types = [
  "stationery", "stationery_store", "book_store", "school", "university", "college",
  "hostel", "lodging", "hospital", "gym", "bus_station", "transit_station", "shopping_mall", "office",
];
for (const t of types) {
  await call(`nearby ${t}`, "nearbysearch", { location: loc, types: t, layers: "venue", radius: "1000", limit: "50" });
}

// 3. Text search as a fallback for counting
await call("text 'stationery shop'", "textsearch", { input: "stationery shop", location: loc, radius: "1000" });
await call("text 'xerox'", "textsearch", { input: "xerox", location: loc, radius: "1000" });

// 4. Advanced nearby (ratings / hours?)
await call("advanced nearby restaurant", "nearbysearch/advanced", { location: loc, types: "restaurant", layers: "venue", radius: "1000", limit: "10" });

writeFileSync(OUT, JSON.stringify(raw, null, 2));
console.log(`\nRaw responses saved to ${OUT} (${raw.length} calls used)`);
