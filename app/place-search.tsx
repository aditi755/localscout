"use client";

import { useEffect, useState } from "react";
import { cityAt, type City, type Point } from "./explore/shared";

export const INPUT = "w-full rounded-xl border border-line bg-card px-3 py-2 text-ink placeholder:text-ink-faint transition";

export type Hit = { name: string; kind: string; source: string; lat: number; lng: number };

/** Type a neighbourhood or landmark, pick it from the list. Clears itself after a pick. */
export function PlaceSearch({ city, placeholder, onPick, inputClassName = INPUT }: { city: string; placeholder: string; onPick: (h: Hit) => void; inputClassName?: string }) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ key: string; hits: Hit[] | null } | null>(null);
  const q = query.trim();
  const key = `${city}|${q}`;
  const current = q.length >= 2 && found?.key === key ? found : null;

  useEffect(() => {
    if (q.length < 2) return;
    const abort = new AbortController();
    const t = setTimeout(async () => {
      let hits: Hit[] | null = null;
      try {
        const res = await fetch(`/api/locations/search?${new URLSearchParams({ city, q, limit: "8" })}`, { signal: abort.signal });
        if (res.ok) hits = (await res.json()).results ?? [];
      } catch { /* reported below as "couldn't search" */ }
      if (!abort.signal.aborted) setFound({ key, hits });
    }, 250);
    return () => { clearTimeout(t); abort.abort(); };
  }, [q, city, key]);

  return (
    <div className="relative">
      <input className={inputClassName} aria-label={placeholder} placeholder={placeholder} value={query} onChange={(e) => setQuery(e.target.value)} />
      {current && (
        <ul className="absolute z-10 mt-1.5 max-h-72 w-full overflow-y-auto rounded-xl border border-line bg-card py-1 text-sm shadow-[0_8px_24px_rgb(61_58_53/0.08)]">
          {current.hits?.map((h, i) => (
            <li key={`${h.name}-${i}`}>
              <button className="w-full px-3 py-2 text-left transition-colors hover:bg-cream" onClick={() => { setQuery(""); onPick(h); }}>
                <span className="font-semibold">{h.name}</span>
                {h.source !== "locality" && <span className="ml-2 text-xs text-ink-faint">{h.kind.replace("landmark: ", "").replace(/_/g, " ")}</span>}
              </button>
            </li>
          ))}
          {!current.hits?.length && (
            <li className="px-3 py-2 text-ink-soft">{current.hits ? "We couldn't find that. Try a bigger neighbourhood nearby." : "Search isn't working right now. Please try again."}</li>
          )}
        </ul>
      )}
    </div>
  );
}

/** Uses the phone's location if it's inside a city we cover. Nothing is stored. */
export function LocateButton({ cities, onFound, className }: { cities: City[]; onFound: (p: Point, city: string) => void; className: string }) {
  const [status, setStatus] = useState<string | null>(null);
  return (
    <div>
      <button className={className} disabled={!cities.length}
        onClick={() => {
          if (!navigator.geolocation) { setStatus("Your browser can't share your location."); return; }
          setStatus("Finding you…");
          navigator.geolocation.getCurrentPosition(
            ({ coords }) => {
              const p = { lat: coords.latitude, lng: coords.longitude };
              const city = cityAt(cities, p);
              if (!city) { setStatus(`You're outside the cities we cover (${cities.map((c) => c.name).join(", ")}).`); return; }
              setStatus(null);
              onFound(p, city.slug);
            },
            () => setStatus("We couldn't get your location. Check that location is allowed, or search instead."),
            { enableHighAccuracy: true, timeout: 10_000 },
          );
        }}>
        Use my location
      </button>
      <p role="status" className="text-xs text-ink-soft empty:hidden">{status}</p>
    </div>
  );
}
