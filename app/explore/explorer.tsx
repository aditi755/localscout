"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Map as MLMap, GeoJSONSource, Marker, MapMouseEvent, Popup } from "maplibre-gl";
import { circle } from "@turf/turf";
import "maplibre-gl/dist/maplibre-gl.css";
import { radiusLabel } from "@/lib/analysis/insights";
import { term, walkMinutes } from "@/lib/plain";
import { INPUT, LocateButton, PlaceSearch } from "../place-search";
import { AreasPanel, HeatLegend } from "./areas-panel";
import { Icon } from "./icons";
import { Insights, Verdict, type Tab } from "./results";
import { DEFAULT_VIEW, HEAT, humanType, REL, viewQuery, type Areas, type Biz, type City, type Focus, type Point, type Rel, type Result, type View } from "./shared";

type Category = { slug: string; name: string };
type Fetched = { key: string; result: Result | null; error: string | null; retryable?: boolean };

const INK = "#3d3a35";
const CARD = "#fffdf9";
const RADII = [500, 1000, 2000];
/** Open listings are thin for these, so shop counts are probably too low (coverage_notes in the database). */
const THIN_LISTINGS = new Set(["kirana-grocery", "stationery-books", "coaching-tuition", "clothing-footwear"]);
const MAP_HOST = "https://tiles.openfreemap.org/";
const MAP_STYLE = `${MAP_HOST}styles/liberty`;
const CONNECTION_ERROR = "We couldn't load this spot. Check your connection and try again.";
const DRAG_PAUSE_MS = 300; // re-analyse when the pin rests this long mid-drag
const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
const REL_COLOR = ["match", ["get", "relationship"],
  "direct", REL.direct.color, "indirect", REL.indirect.color,
  "complementary", REL.complementary.color, REL.demand_indicator.color] as unknown as string;

const zoomFor = (radius: number) => (radius >= 2000 ? 13 : 14);
const radiusShape = (p: Point, radius: number) => circle([p.lng, p.lat], radius / 1000, { steps: 96, units: "kilometers" });

export default function Explorer({ initial }: { initial: View }) {
  const [cities, setCities] = useState<City[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [city, setCity] = useState(initial.city);
  const [category, setCategory] = useState(initial.category);
  const [radius, setRadius] = useState(initial.radius);
  const [point, setPoint] = useState<Point | null>(initial.point);
  const [visible, setVisible] = useState<Record<Rel, boolean>>({ direct: true, indirect: false, complementary: false, demand_indicator: false });
  const [configError, setConfigError] = useState<string | null>(null);
  const [fetched, setFetched] = useState<Fetched | null>(null);
  const [attempt, setAttempt] = useState(0); // bumped by "Try again"
  const [place, setPlace] = useState<string | null>(null); // name of the searched or suggested area
  const [areasFetched, setAreasFetched] = useState<{ key: string; areas: Areas | null } | null>(null);
  const [activePick, setActivePick] = useState<number | null>(null);
  const [heatLevel, setHeatLevel] = useState<number | null>(null); // shade under the mouse
  const [hover, setHover] = useState<Focus | null>(null);
  const [selected, setSelected] = useState<Focus | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [showHeat, setShowHeat] = useState(false); // where competitors cluster
  const wide = useWide();

  // Results are keyed by the request that produced them; loading = latest request not answered yet.
  // While loading, the previous result for the same city stays on screen (dimmed).
  const urlQuery = viewQuery({ city, category, radius, point });
  const requestKey = point ? urlQuery : null;
  const current = fetched && fetched.key === requestKey ? fetched : null;
  const loading = requestKey !== null && !current;
  const previous = loading && fetched?.result?.city.slug === city ? fetched.result : null;
  const result = current?.result ?? previous;
  const error = current?.error ?? configError;

  // Without a point, the map answers "where should I look?".
  const areasKey = `${city}|${category}`;
  const areasCurrent = areasFetched?.key === areasKey ? areasFetched : null;
  const areas = point ? null : areasCurrent?.areas ?? null;
  const needAreas = !point && !areasCurrent;

  const mapDiv = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const popup = useRef<Popup | null>(null);
  const MarkerClass = useRef<typeof Marker | null>(null);
  const pickPins = useRef<HTMLElement[]>([]);
  const panel = useRef<HTMLElement>(null);
  const dragging = useRef(false);
  const bizById = useRef(new Map<string, Biz>());
  const initialView = useRef(initial);
  const [mapReady, setMapReady] = useState(false);

  /** Put the pin somewhere. Moved by hand (click or drag), it no longer has a place name. */
  const movePoint = useCallback((p: Point, name: string | null = null) => {
    setPoint({ lat: p.lat, lng: p.lng }); setPlace(name); setSelected(null); setActivePick(null); setHeatLevel(null);
  }, []);
  const goTo = useCallback((p: Point, name: string | null, r: number) => {
    movePoint(p, name);
    setRadius(r);
    map.current?.flyTo({ center: [p.lng, p.lat], zoom: zoomFor(r) });
  }, [movePoint]);

  function clearPoint() { setPoint(null); setPlace(null); setSelected(null); }

  // Start the panel from the top when switching between suggestions and a result.
  const hasPoint = point !== null;
  useEffect(() => { panel.current?.scrollTo(0, 0); }, [hasPoint]);

  // ---- keep the address bar shareable ---------------------------------------------
  const writtenUrl = useRef(viewQuery(initial));
  useEffect(() => {
    if (writtenUrl.current === urlQuery) return;
    writtenUrl.current = urlQuery;
    window.history.replaceState(null, "", `?${urlQuery}`);
  }, [urlQuery]);

  // ---- config --------------------------------------------------------------
  useEffect(() => {
    Promise.all([fetch("/api/cities").then((r) => r.json()), fetch("/api/categories").then((r) => r.json())])
      .then(([c, k]: [{ cities?: City[] }, { categories?: Category[] }]) => {
        const cs = c.cities ?? [], ks = k.categories ?? [];
        setCities(cs); setCategories(ks);
        // A link can name a city or category that doesn't exist (any more).
        const { city: linkCity, category: linkCategory } = initialView.current;
        if (cs.length && !cs.some((x) => x.slug === linkCity)) { setCity(DEFAULT_VIEW.city); setPoint(null); }
        if (ks.length && !ks.some((x) => x.slug === linkCategory)) setCategory(DEFAULT_VIEW.category);
      })
      .catch((e) => setConfigError(String(e)));
  }, []);

  // ---- map init -------------------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ml = await import("maplibre-gl");
      if (cancelled || !mapDiv.current || map.current) return;
      // Worker file is copied to /public by scripts/copy-maplibre-worker.mjs (predev/prebuild).
      ml.setWorkerUrl(new URL("/maplibre/maplibre-gl-worker.mjs", window.location.origin).href);
      const start = initialView.current;
      const m = new ml.Map({
        container: mapDiv.current, style: MAP_STYLE,
        // Load the street map through our own domain (see rewrites in next.config.ts).
        transformRequest: (url) => ({ url: url.startsWith(MAP_HOST) ? `${window.location.origin}/map/${url.slice(MAP_HOST.length)}` : url }),
        center: start.point ? [start.point.lng, start.point.lat] : [73.8567, 18.5204],
        zoom: start.point ? zoomFor(start.radius) : 11,
      });
      m.addControl(new ml.NavigationControl(), "top-right");
      m.addControl(new ml.ScaleControl({ unit: "metric" }), "bottom-left");
      map.current = m;
      MarkerClass.current = ml.Marker;
      marker.current = new ml.Marker({ color: "#5e7a66", draggable: true });
      // Closed from code, not on every map click, so moving between dots doesn't close the new popup.
      popup.current = new ml.Popup({ offset: 10, closeOnClick: false });

      // Registered before the style loads so a click on a slow connection isn't lost.
      m.on("click", (e: MapMouseEvent) => {
        if (m.getLayer("points") && m.queryRenderedFeatures(e.point, { layers: ["clusters", "points"] }).length) return;
        movePoint({ lat: e.lngLat.lat, lng: e.lngLat.lng });
      });

      // "style.load", not "load": the latter waits for every tile, leaving a shared link without its pin.
      m.once("style.load", () => {
        // "Where should I look?" squares, under the street and place names.
        m.addImage("no-data", stripes());
        m.addSource("heat", { type: "geojson", data: EMPTY });
        const firstLabel = m.getStyle().layers.find((l) => l.type === "symbol")?.id;
        m.addLayer({ id: "heat-none", type: "fill", source: "heat", filter: ["==", ["get", "level"], 0], paint: { "fill-pattern": "no-data", "fill-opacity": 0.55, "fill-antialias": false } }, firstLabel);
        m.addLayer({
          id: "heat", type: "fill", source: "heat", filter: [">", ["get", "level"], 0],
          paint: { "fill-color": ["match", ["get", "level"], 1, HEAT[1], 2, HEAT[2], 3, HEAT[3], HEAT[4]], "fill-opacity": 0.6, "fill-antialias": false },
        }, firstLabel);
        for (const l of ["heat", "heat-none"]) {
          m.on("mousemove", l, (e) => setHeatLevel(Number(e.features?.[0]?.properties.level)));
          m.on("mouseleave", l, () => setHeatLevel(null));
        }

        m.addSource("radius", { type: "geojson", data: EMPTY });
        m.addLayer({ id: "radius-fill", type: "fill", source: "radius", paint: { "fill-color": "#7f9b86", "fill-opacity": 0.08 } });
        m.addLayer({ id: "radius-line", type: "line", source: "radius", paint: { "line-color": "#5e7a66", "line-width": 1.5, "line-dasharray": [2, 2] } });

        // Walking-distance rings inside the circle, labelled at the top.
        m.addSource("rings", { type: "geojson", data: EMPTY });
        m.addLayer({ id: "rings-line", type: "line", source: "rings", filter: ["==", ["geometry-type"], "Polygon"], paint: { "line-color": "#5e7a66", "line-width": 1, "line-opacity": 0.35, "line-dasharray": [1, 3] } });
        m.addLayer({
          id: "rings-label", type: "symbol", source: "rings", filter: ["==", ["geometry-type"], "Point"],
          layout: { "text-field": ["get", "label"], "text-size": 11, "text-font": ["Noto Sans Bold"], "text-allow-overlap": true },
          paint: { "text-color": "#5e7a66", "text-halo-color": CARD, "text-halo-width": 2 },
        });

        // Where shops like yours cluster (off until switched on).
        m.addSource("crowd", { type: "geojson", data: EMPTY });
        m.addLayer({
          id: "crowd", type: "heatmap", source: "crowd", layout: { visibility: "none" },
          paint: {
            "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 11, 30, 13, 45, 16, 80],
            "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 11, 1, 15, 2],
            "heatmap-opacity": 0.85,
            "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"],
              0, "rgba(201,138,116,0)", 0.2, "rgba(233,196,170,0.55)", 0.5, "rgba(201,138,116,0.75)", 0.8, "rgba(168,88,74,0.85)", 1, "rgba(120,52,40,0.9)"],
          },
        }, firstLabel);

        m.addSource("biz", { type: "geojson", data: EMPTY, cluster: true, clusterRadius: 40, clusterMaxZoom: 15 });
        m.addLayer({
          id: "clusters", type: "circle", source: "biz", filter: ["has", "point_count"],
          paint: { "circle-color": INK, "circle-opacity": 0.7, "circle-radius": ["step", ["get", "point_count"], 14, 20, 18, 100, 24], "circle-stroke-color": CARD, "circle-stroke-width": 2 },
        });
        m.addLayer({
          id: "cluster-count", type: "symbol", source: "biz", filter: ["has", "point_count"],
          layout: { "text-field": ["get", "point_count_abbreviated"], "text-size": 12, "text-font": ["Noto Sans Bold"] },
          paint: { "text-color": CARD },
        });
        m.addLayer({
          id: "points", type: "circle", source: "biz", filter: ["!", ["has", "point_count"]],
          paint: { "circle-radius": 6, "circle-stroke-color": CARD, "circle-stroke-width": 1.5, "circle-color": REL_COLOR },
        });
        // Highlighted business: its own unclustered source, so it shows even when its dot is inside a cluster.
        m.addSource("active", { type: "geojson", data: EMPTY });
        m.addLayer({ id: "active-halo", type: "circle", source: "active", paint: { "circle-radius": 18, "circle-color": REL_COLOR, "circle-opacity": 0.3 } });
        m.addLayer({ id: "active-dot", type: "circle", source: "active", paint: { "circle-radius": 9, "circle-color": REL_COLOR, "circle-stroke-color": INK, "circle-stroke-width": 2 } });

        const bizAt = (e: { features?: { properties: Record<string, unknown> }[] }) => bizById.current.get(String(e.features?.[0]?.properties.id));
        m.on("click", "clusters", async (e) => {
          const f = m.queryRenderedFeatures(e.point, { layers: ["clusters"] })[0];
          const zoom = await (m.getSource("biz") as GeoJSONSource).getClusterExpansionZoom(f.properties.cluster_id);
          m.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom });
        });
        m.on("click", "points", (e) => {
          const biz = bizAt(e);
          if (!biz) return;
          setSelected({ biz, from: "map" });
          setTab("shops");
        });
        m.on("mousemove", "points", (e) => {
          const biz = bizAt(e);
          if (biz) setHover((h) => (h?.biz === biz ? h : { biz, from: "map" }));
        });
        m.on("mouseleave", "points", () => setHover(null));
        for (const l of ["clusters", "points"]) {
          m.on("mouseenter", l, () => (m.getCanvas().style.cursor = "pointer"));
          m.on("mouseleave", l, () => (m.getCanvas().style.cursor = ""));
        }
        setMapReady(true);
      });
    })();
    return () => { cancelled = true; map.current?.remove(); map.current = null; };
  }, [movePoint]);

  // ---- show the whole city until a point is chosen -----------------------------------
  useEffect(() => {
    const c = cities.find((x) => x.slug === city);
    if (!c || !map.current || point) return;
    map.current.fitBounds([[c.xmin, c.ymin], [c.xmax, c.ymax]], { padding: 20, duration: 800 });
  }, [city, cities, mapReady, point]);

  // ---- run analysis whenever the request changes -----------------------------------
  useEffect(() => {
    if (!requestKey) return;
    const abort = new AbortController();
    (async () => {
      let next: Fetched;
      try {
        const res = await fetch(`/api/explore?${requestKey}`, { signal: abort.signal });
        const body = await res.json();
        next = res.ok ? { key: requestKey, result: body, error: null }
          : res.status >= 500 ? { key: requestKey, result: null, error: CONNECTION_ERROR, retryable: true }
          : { key: requestKey, result: null, error: body.error ?? `HTTP ${res.status}` };
      } catch {
        next = { key: requestKey, result: null, error: CONNECTION_ERROR, retryable: true };
      }
      if (!abort.signal.aborted) setFetched(next);
    })();
    return () => abort.abort();
  }, [requestKey, attempt]);

  // ---- areas worth a visit ----------------------------------------------------
  useEffect(() => {
    if (!needAreas) return;
    const abort = new AbortController();
    (async () => {
      let found: Areas | null = null;
      try {
        const res = await fetch(`/api/areas?${new URLSearchParams({ city, category })}`, { signal: abort.signal });
        if (res.ok) found = await res.json();
      } catch { /* the panel says it couldn't load */ }
      if (!abort.signal.aborted) setAreasFetched({ key: areasKey, areas: found });
    })();
    return () => abort.abort();
  }, [needAreas, areasKey, city, category]);

  useEffect(() => {
    const m = map.current, Pin = MarkerClass.current;
    if (!m || !Pin || !mapReady) return;
    (m.getSource("heat") as GeoJSONSource).setData(areas ? squares(areas) : EMPTY);
    const pins = (areas?.picks ?? []).map((p, i) => {
      const el = document.createElement("button");
      el.className = PICK_PIN;
      el.textContent = String(i + 1);
      el.setAttribute("aria-label", `${i + 1}: ${p.name}`);
      el.addEventListener("click", (e) => { e.stopPropagation(); goTo(p, p.name, areas!.radius_m); });
      el.addEventListener("mouseenter", () => setActivePick(i));
      el.addEventListener("mouseleave", () => setActivePick(null));
      return new Pin({ element: el }).setLngLat([p.lng, p.lat]).addTo(m);
    });
    pickPins.current = pins.map((p) => p.getElement());
    return () => { pins.forEach((p) => p.remove()); pickPins.current = []; };
  }, [areas, mapReady, goTo]);

  useEffect(() => {
    pickPins.current.forEach((el, i) => el.classList.toggle("is-active", i === activePick));
  }, [activePick, areas]);

  // ---- draw pin and radius ---------------------------------------------------
  useEffect(() => {
    const m = map.current;
    if (!m || !mapReady || dragging.current) return; // mid-drag the pin is ahead of `point`
    if (point) marker.current?.setLngLat([point.lng, point.lat]).addTo(m);
    else marker.current?.remove();
    (m.getSource("radius") as GeoJSONSource).setData(point ? radiusShape(point, radius) : EMPTY);
    (m.getSource("rings") as GeoJSONSource).setData(point ? rings(point, radius) : EMPTY);
  }, [point, radius, mapReady]);

  // ---- drag the pin: the circle follows live, the analysis runs on pause or drop ---------
  useEffect(() => {
    const m = map.current, pin = marker.current;
    if (!m || !pin || !mapReady) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const commit = () => { const { lat, lng } = pin.getLngLat(); movePoint({ lat, lng }); };
    const onDrag = () => {
      dragging.current = true;
      (m.getSource("radius") as GeoJSONSource).setData(radiusShape(pin.getLngLat(), radius));
      (m.getSource("rings") as GeoJSONSource).setData(rings(pin.getLngLat(), radius));
      clearTimeout(timer);
      timer = setTimeout(commit, DRAG_PAUSE_MS);
    };
    const onEnd = () => { clearTimeout(timer); dragging.current = false; commit(); };
    pin.on("drag", onDrag);
    pin.on("dragend", onEnd);
    return () => { clearTimeout(timer); pin.off("drag", onDrag); pin.off("dragend", onEnd); };
  }, [radius, mapReady, movePoint]);

  // ---- draw businesses ---------------------------------------------------------
  const shown = useMemo(() => (result?.businesses ?? []).filter((b) => visible[b.relationship]), [result, visible]);
  useEffect(() => {
    const m = map.current;
    if (!m || !mapReady) return;
    bizById.current = new Map(shown.map((b) => [b.id, b]));
    (m.getSource("biz") as GeoJSONSource).setData({ type: "FeatureCollection", features: shown.map(feature) });
  }, [shown, mapReady]);

  // ---- where shops like yours cluster ---------------------------------------------------
  const competitors = useMemo(() => (point ? (result?.businesses ?? []).filter((b) => b.relationship === "direct") : []), [result, point]);
  useEffect(() => {
    const m = map.current;
    if (!m || !mapReady) return;
    (m.getSource("crowd") as GeoJSONSource).setData({ type: "FeatureCollection", features: competitors.map(feature) });
    const on = showHeat && competitors.length > 0;
    m.setLayoutProperty("crowd", "visibility", on ? "visible" : "none");
    // Fade the dots so the heat reads clearly.
    m.setPaintProperty("clusters", "circle-opacity", on ? 0.18 : 0.7);
    m.setPaintProperty("cluster-count", "text-opacity", on ? 0.35 : 1);
    m.setPaintProperty("points", "circle-opacity", on ? 0.35 : 1);
  }, [competitors, showHeat, mapReady]);

  // ---- highlight + popup ---------------------------------------------------------
  const focus = hover?.biz ?? selected?.biz ?? null;
  const active = useMemo(() => (focus && shown.find((b) => b.id === focus.id)) || null, [focus, shown]);
  useEffect(() => {
    const m = map.current;
    if (!m || !mapReady) return;
    (m.getSource("active") as GeoJSONSource).setData({ type: "FeatureCollection", features: active ? [feature(active)] : [] });
  }, [active, mapReady]);

  useEffect(() => {
    const m = map.current;
    if (!m || !mapReady) return;
    if (!selected) { popup.current?.remove(); return; }
    const b = selected.biz;
    popup.current?.setLngLat([b.lng, b.lat]).setHTML(
      `<strong>${esc(b.name)}</strong><br/>${esc(humanType(b.place_type))} · ${esc(b.relationship === "direct" ? "Sells what you would sell" : REL[b.relationship].label)}<br/>${b.distance_m} m away`
      + (b.address ? `<br/><small>${esc(b.address)}</small>` : "") + (b.phone ? `<br/><small>${esc(b.phone)}</small>` : ""),
    ).addTo(m);
  }, [selected, mapReady]);

  const hoverRow = useCallback((biz: Biz | null) => setHover(biz && { biz, from: "list" }), []);
  const selectRow = useCallback((biz: Biz) => {
    setSelected({ biz, from: "list" });
    map.current?.easeTo({ center: [biz.lng, biz.lat], zoom: Math.max(map.current.getZoom(), 16) });
  }, []);

  const cityName = cities.find((c) => c.slug === city)?.name ?? "the city";
  const t = term(category, categories.find((c) => c.slug === category)?.name);
  // Third column on wide screens; under the verdict otherwise.
  const insights = result && (
    <Insights result={result} updating={loading} tab={tab} onTab={setTab}
      shown={shown} active={active} hover={hover} selected={selected} onHover={hoverRow} onSelect={selectRow} />
  );
  return (
    <div className="flex h-dvh w-full flex-col-reverse bg-paper text-sm text-ink md:flex-row">
      <aside ref={panel} className="min-h-0 flex-1 overflow-y-auto border-line bg-paper px-5 py-5 md:w-[400px] md:flex-none md:border-r">
        <div className="mb-4 flex items-end justify-between gap-3">
          <h1 className="font-hand text-3xl font-semibold leading-none"><Link href="/" title="Start again">LocalScout</Link></h1>
          {point && <Share text={`Opening a ${t.one} ${place ? `in ${place}, ${cityName}` : `in ${cityName}`}? Here's what's around:`} />}
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label="I want to open">
              <select className={INPUT} value={category} onChange={(e) => { setCategory(e.target.value); setSelected(null); }}>
                {categories.map((c) => <option key={c.slug} value={c.slug}>{term(c.slug, c.name).label}</option>)}
              </select>
            </Field>
            <Field label="In">
              <select className={INPUT} value={city} onChange={(e) => { setCity(e.target.value); clearPoint(); }}>
                {cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </select>
            </Field>
          </div>
          <PlaceSearch city={city} placeholder={point ? "Try another neighbourhood" : "Have a place in mind? Search it"} onPick={(h) => goTo(h, h.name, radius)} />
          {point ? (
            <>
              <div className="flex gap-1 rounded-2xl border border-line bg-card p-1" role="group" aria-label="How far to look">
                {RADII.map((r) => (
                  <button key={r} aria-pressed={radius === r} onClick={() => { setRadius(r); setSelected(null); }}
                    className={`flex-1 rounded-xl px-2 py-1.5 leading-tight transition-colors ${radius === r ? "bg-sage-deep text-card" : "text-ink-soft hover:bg-cream"}`}>
                    {radiusLabel(r)}<span className="block text-[11px]">{walkMinutes(r)} min walk</span>
                  </button>
                ))}
              </div>
              <button className="text-sm font-semibold text-sage-deep underline underline-offset-4" onClick={clearPoint}>Back to areas worth a visit</button>
            </>
          ) : (
            <LocateButton cities={cities} className="text-sm font-semibold text-sage-deep underline underline-offset-4"
              onFound={(p, slug) => { setCity(slug); goTo(p, null, radius); }} />
          )}
        </div>

        {!point && (
          <AreasPanel areas={areas} failed={areasCurrent !== null && !areasCurrent.areas} t={t} cityName={cityName} limited={THIN_LISTINGS.has(category)}
            activePick={activePick} onHover={setActivePick} onChoose={(p) => goTo(p, p.name, areas?.radius_m ?? radius)} />
        )}
        <p role="status" className={loading ? "mt-5 font-hand text-xl leading-none text-ink-soft" : "sr-only"}>
          {loading ? (result ? "updating…" : "having a look around…") : ""}
        </p>
        {error && (
          <div role="alert" className="mt-6 rounded-2xl bg-clay-wash px-4 py-3 text-rose-deep">
            {error}
            {current?.retryable && (
              <button className="mt-2 block font-semibold underline underline-offset-2" onClick={() => { setFetched(null); setAttempt((n) => n + 1); }}>Try again</button>
            )}
          </div>
        )}

        {result && point && (
          <Verdict result={result} place={place} updating={loading}
            visible={visible} onToggleRel={(r) => { setVisible((v) => ({ ...v, [r]: !v[r] })); setSelected(null); }} />
        )}
        {result && point && !wide && <div className="mt-6">{insights}</div>}
      </aside>
      <div className="relative h-[42dvh] min-w-0 shrink-0 md:h-auto md:flex-1">
        <div ref={mapDiv} className="h-full w-full" />
        {areas && <HeatLegend t={t} basis={areas.basis} level={heatLevel} />}
        {point && competitors.length > 2 && (
          <button onClick={() => setShowHeat((s) => !s)} aria-pressed={showHeat}
            className={`absolute left-2.5 top-2.5 flex items-center md:top-auto md:bottom-9 gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-sm transition ${showHeat ? "border-rose-deep bg-clay-wash text-rose-deep" : "border-line bg-card/95 text-ink-soft hover:text-ink"}`}>
            <Icon name="heat" className="h-4 w-4" />{showHeat ? `Showing where ${t.many} cluster` : `Where ${t.many} cluster`}
          </button>
        )}
      </div>
      {result && point && wide && (
        <aside className="w-[400px] flex-none overflow-y-auto border-l border-line bg-paper px-5 py-4" aria-label="Details">
          {insights}
        </aside>
      )}
    </div>
  );
}

/** True on screens wide enough for the third column. */
function useWide() {
  return useSyncExternalStore(
    (cb) => { const q = window.matchMedia(WIDE); q.addEventListener("change", cb); return () => q.removeEventListener("change", cb); },
    () => window.matchMedia(WIDE).matches,
    () => true,
  );
}
const WIDE = "(min-width: 1180px)";

/** Labelled distance rings (and walking time) inside the search circle. */
function rings(p: Point, radius: number): GeoJSON.FeatureCollection {
  const steps = [250, 500, 1000, 2000].filter((r) => r <= radius && r >= radius / 2);
  return {
    type: "FeatureCollection",
    features: steps.flatMap((r) => {
      const label = `${r >= 1000 ? `${r / 1000} km` : `${r} m`} · ${walkMinutes(r)} min`;
      const top: GeoJSON.Feature = { type: "Feature", properties: { label }, geometry: { type: "Point", coordinates: [p.lng, p.lat + r / 111_320] } };
      return r === radius ? [top] : [radiusShape(p, r), top];
    }),
  };
}

const PICK_PIN = "pick-pin";

function Share({ text }: { text: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (status === "idle") return;
    const t = setTimeout(() => setStatus("idle"), 2500);
    return () => clearTimeout(t);
  }, [status]);
  const cls = "rounded-full border border-line bg-card px-3 py-1 text-xs text-ink-soft transition-colors hover:bg-cream";
  return (
    <div className="flex gap-1.5">
      <button className={cls} aria-live="polite"
        onClick={async () => {
          try { await navigator.clipboard.writeText(window.location.href); setStatus("copied"); } catch { setStatus("failed"); }
        }}>
        {status === "copied" ? "Link copied" : status === "failed" ? "Copy the address bar" : "Copy link"}
      </button>
      <button className={cls}
        onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${window.location.href}`)}`, "_blank", "noopener")}>
        WhatsApp
      </button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block min-w-0"><span className="mb-1 block text-xs font-semibold text-ink-soft">{label}</span>{children}</label>;
}

function feature(b: Biz): GeoJSON.Feature {
  return { type: "Feature", geometry: { type: "Point", coordinates: [b.lng, b.lat] }, properties: { id: b.id, relationship: b.relationship } };
}

function squares({ grid: g, cells }: Areas): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: cells.map(([row, col, level]) => {
      const s = g.lat0 + row * g.dlat, w = g.lng0 + col * g.dlng, n = s + g.dlat, e = w + g.dlng;
      return { type: "Feature", properties: { level }, geometry: { type: "Polygon", coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] } };
    }),
  };
}

/** Diagonal stripes for "not enough data". */
function stripes() {
  const size = 8, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      if ((x + y) % size === 0) data.set([0x78, 0x71, 0x66, 200], (y * size + x) * 4);
  return { width: size, height: size, data };
}

function esc(s: unknown) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
