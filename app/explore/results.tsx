"use client";

import { memo, useEffect, useRef, useState } from "react";
import { formatPeople, radiusLabel } from "@/lib/analysis/insights";
import type { Audience, Band, EvidenceStatus, Insight } from "@/lib/analysis/types";
import { AUDIENCE_PLACES, term, walkMinutes, type Term } from "@/lib/plain";
import { AgeStrip, Donut, PairBars, Steps } from "./charts";
import { Icon, IconBadge, type IconName } from "./icons";
import { humanType, REL, type Biz, type Focus, type Rel, type Result } from "./shared";
import { buildChecklist, buildSummary, type Part } from "./summary";

const EVIDENCE: Record<EvidenceStatus, { label: string; hint: string; cls: string }> = {
  observed_fact: { label: "Counted", hint: "Counted directly from the data", cls: "bg-sage-wash text-sage-deep" },
  inferred_pattern: { label: "Our reading", hint: "What the numbers suggest to us", cls: "bg-sky-wash text-sky-deep" },
  hypothesis: { label: "Worth checking", hint: "Might be true: check it in person", cls: "bg-honey-wash text-honey-deep" },
};
// Already said by the headline and the tiles.
const IN_SUMMARY = new Set(["people_per_shop_pattern", "opportunity_hypothesis", "data_quality"]);
const BAND_SHORT: Record<Band, string> = { low: "Fewer than usual", typical: "About normal", high: "More than usual", very_high: "Far more than usual" };
const BAND_TEXT: Record<Band, string> = { low: "fewer than usual", typical: "about normal", high: "more than usual", very_high: "far more than usual" };
const AUDIENCE_ICON: Record<string, IconName> = { residents: "home", students: "school", workers: "office", visitors: "visitors" };

export type Tab = "overview" | "people" | "shops" | "next";
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: "overview", label: "Overview", icon: "overview" },
  { id: "people", label: "People", icon: "people" },
  { id: "shops", label: "Shops", icon: "store" },
  { id: "next", label: "Next steps", icon: "check" },
];

// ============================================================================================
// Left column: what this spot looks like, in one glance
// ============================================================================================

export function Verdict({ result, place, updating, visible, onToggleRel }: {
  result: Result; place: string | null; updating: boolean; visible: Record<Rel, boolean>; onToggleRel: (r: Rel) => void;
}) {
  const { metrics: m } = result;
  const t = term(result.category.slug, result.category.name);
  const summary = buildSummary(result);
  const shops = summary.rows.find((r) => r.key === "shops");
  return (
    <div className={`mt-5 space-y-5 transition-opacity ${updating ? "opacity-50" : ""}`} aria-busy={updating}>
      <section data-testid="summary" className="rounded-3xl border border-line bg-card p-4">
        <div className="flex items-center gap-3">
          <IconBadge d={t.icon} tone="clay" size="lg" />
          <p className="text-xs leading-snug text-ink-soft">
            Opening a <b className="font-semibold text-ink">{t.one}</b><br />
            {place ? `in ${place}` : "at your pin"}, {result.city.name} · {radiusLabel(m.radius_m)} around
          </p>
        </div>
        <h2 className="mt-3 font-hand text-[1.9rem] font-semibold leading-[1.1]">{summary.headline}</h2>
        <p className="mt-1.5 text-ink-soft">{summary.meaning}</p>
        {shops && (
          <div className="mt-4 border-t border-line pt-3">
            <p className="font-semibold"><Parts parts={shops.parts} /></p>
            {shops.note && <p className="text-xs text-ink-soft">{shops.note}</p>}
            {shops.meter !== undefined && <Meter at={shops.meter} labels />}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-xs font-semibold text-ink-soft">Show on the map</h2>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(REL) as Rel[]).filter((r) => r === "direct" || m.counts[r] > 0).map((r) => (
            <label key={r} title={REL[r].hint}
              className={`relative flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition has-focus-visible:ring-2 has-focus-visible:ring-sage ${visible[r] ? "border-ink-soft bg-card font-semibold" : "border-line text-ink-soft hover:bg-cream"}`}>
              <input type="checkbox" className="sr-only" checked={visible[r]} onChange={() => onToggleRel(r)} />
              <Dot rel={r} />
              {r === "direct" ? cap(t.many) : REL[r].label}
              <span className="tabular-nums">{m.counts[r]}</span>
            </label>
          ))}
        </div>
        <p className="mt-2 text-xs text-ink-faint">{summary.caution}</p>
      </section>
    </div>
  );
}

// ============================================================================================
// Right column: the detail, as visuals in four tabs
// ============================================================================================

type InsightProps = {
  result: Result;
  updating: boolean;
  tab: Tab;
  onTab: (t: Tab) => void;
  shown: Biz[];
  active: Biz | null;
  hover: Focus | null;
  selected: Focus | null;
  onHover: (b: Biz | null) => void;
  onSelect: (b: Biz) => void;
};

export function Insights(p: InsightProps) {
  const { result, tab } = p;
  const t = term(result.category.slug, result.category.name);
  return (
    <div className={`transition-opacity ${p.updating ? "opacity-50" : ""}`} aria-busy={p.updating}>
      <div role="tablist" aria-label="Details" className="sticky top-0 z-10 -mx-1 grid grid-cols-4 gap-1 rounded-2xl bg-cream/90 p-1 backdrop-blur">
        {TABS.map((x) => (
          <button key={x.id} role="tab" aria-selected={tab === x.id} onClick={() => p.onTab(x.id)}
            className={`flex flex-col items-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] transition ${tab === x.id ? "bg-card font-bold text-ink shadow-sm" : "text-ink-soft hover:text-ink"}`}>
            <Icon name={x.icon} className="h-4 w-4" />{x.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="pt-5">
        {tab === "overview" && <Overview result={result} t={t} />}
        {tab === "people" && <People result={result} />}
        {tab === "shops" && <Shops {...p} t={t} />}
        {tab === "next" && <NextSteps result={result} />}
      </div>
    </div>
  );
}

// ---- Overview ---------------------------------------------------------------------------

function Overview({ result, t }: { result: Result; t: Term }) {
  const { metrics: m } = result;
  const city = result.city.name;
  const summary = buildSummary(result);
  const notes = result.insights.filter((i) => i.evidence_status !== "observed_fact" && !IN_SUMMARY.has(i.insight_type));
  const shops = summary.rows.find((r) => r.key === "shops");
  const people = summary.rows.filter((r) => r.key !== "shops" && r.key !== "per-shop");
  const perShop = summary.rows.find((r) => r.key === "per-shop");
  const residents = m.audiences.find((a) => a.slug === "residents");
  const showResidents = residents && residents.value !== null && !people.some((r) => r.key === "residents");
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-2.5 [&>*:last-child:nth-child(odd)]:col-span-2">
        {shops && <Tile icon={<IconBadge d={t.icon} tone="clay" size="sm" />} big={m.counts.direct} label={cap(t.many)} band={bandFromNote(m.baselines.direct, m.counts.direct)} />}
        {people.map((r) => {
          const a = m.audiences.find((x) => x.slug === r.key)!;
          return <Tile key={r.key} icon={<IconBadge name={AUDIENCE_ICON[a.slug] ?? "people"} tone={a.slug === "residents" ? "sage" : "sky"} size="sm" />}
            big={a.value ?? 0} approx={a.unit === "people"} label={a.unit === "people" ? "people live here" : AUDIENCE_PLACES[a.slug] ?? a.name} band={a.band} />;
        })}
        {showResidents && <Tile icon={<IconBadge name="home" tone="sage" size="sm" />} big={residents.value!} approx label="people live here"
          band={residents.reliable ? residents.band : null} warn={!residents.reliable ? "Rough estimate" : undefined} />}
        <Tile icon={<IconBadge name="sparkle" tone="honey" size="sm" />} big={m.premium.count} label="premium brand outlets" band={m.premium.band} />
        {m.nearest_direct_competitor_m !== null && (
          <Tile icon={<IconBadge name="walk" tone="ink" size="sm" />} big={walkMinutes(m.nearest_direct_competitor_m)} unit="min"
            label={`walk to the closest ${t.one} (${m.nearest_direct_competitor_m} m)`} band={null} />
        )}
      </div>

      {perShop?.compare && (
        <div className="rounded-2xl border border-line bg-card p-4">
          <div className="flex items-center gap-2.5">
            <IconBadge name="balance" tone="ink" size="sm" />
            <p className="font-semibold leading-snug"><Parts parts={perShop.parts} /></p>
          </div>
          <Compare {...perShop.compare} one={t.one} />
          <p className="mt-2 text-xs text-ink-soft">{perShopWords(perShop.compare.here / perShop.compare.city, t.one, city)}</p>
        </div>
      )}

      {notes.length > 0 && (
        <section>
          <Heading icon="info">Good to know</Heading>
          <ul className="space-y-2.5">{notes.map((i) => <Note key={i.insight_type} i={i} />)}</ul>
        </section>
      )}
    </div>
  );
}

function bandFromNote(b: Result["metrics"]["baselines"]["direct"], v: number): Band | null {
  if (!b || b.sample_size < 50) return null;
  return v > b.p90 ? "very_high" : v > b.p75 ? "high" : v < b.p25 ? "low" : "typical";
}

function perShopWords(ratio: number, one: string, city: string) {
  if (ratio >= 1.5) return `Each ${one} here has about ${ratio.toFixed(1)}× as many people as the ${city} average.`;
  if (ratio <= 0.67) return `Each ${one} here shares fewer people than the ${city} average: about ${Math.round(ratio * 100)}% of it.`;
  return `Close to the ${city} average.`;
}

function Tile({ icon, big, approx, unit, label, band, warn }: { icon: React.ReactNode; big: number; approx?: boolean; unit?: string; label: string; band: Band | null | undefined; warn?: string }) {
  return (
    <div className="flex flex-col rounded-2xl border border-line bg-card p-3">
      {icon}
      <span className="mt-2 font-hand text-[2rem] font-bold leading-none"><Num value={big} approx={approx} />{unit && <span className="ml-1 text-xl">{unit}</span>}</span>
      <span className="mt-0.5 text-xs leading-snug text-ink-soft">{label}</span>
      {(band || warn) && <span className={`mt-2 self-start rounded-full px-2 py-0.5 text-[10px] font-bold ${warn ? "bg-clay-wash text-rose-deep" : BAND_CHIP[band!]}`}>{warn ?? BAND_SHORT[band!]}</span>}
    </div>
  );
}
const BAND_CHIP: Record<Band, string> = {
  low: "bg-sky-wash text-sky-deep", typical: "bg-cream text-ink-soft", high: "bg-honey-wash text-honey-deep", very_high: "bg-clay-wash text-rose-deep",
};

// ---- People -----------------------------------------------------------------------------

function People({ result }: { result: Result }) {
  const { metrics: m } = result;
  const city = result.city.name;
  const prof = m.resident_profile, area = m.area_character, pr = m.premium;
  const focus = prof?.groups.filter((g) => g.focus) ?? [];
  const women = prof?.groups.find((g) => g.slug === "women_15_59");
  return (
    <div className="space-y-7">
      <section>
        <Heading icon="walk">Who comes here</Heading>
        <ul className="space-y-2">
          {m.audiences.filter((a) => a.value !== null).map((a) => <AudienceRow key={a.slug} a={a} city={city} />)}
        </ul>
      </section>

      {prof && (
        <section>
          <Heading icon="people">Who lives here <span className="font-normal text-ink-soft">· {prof.year ? `${prof.year} estimate` : "older estimate"}</span></Heading>
          <AgeStrip groups={prof.groups} />
          {focus.length > 0 && (
            <ul className="mt-4 space-y-2">
              {focus.map((g) => (
                <li key={g.slug} className="flex items-start gap-3 rounded-2xl bg-sage-wash/60 px-3 py-2.5">
                  <span className="font-hand text-2xl font-bold leading-none text-sage-deep">{pct(g.share)}</span>
                  <span className="text-xs leading-snug">
                    <b className="block text-sm">{g.label}</b>
                    <span className="text-ink-soft">{g.band && g.city_typical ? `${cap(BAND_TEXT[g.band])} for ${city} (most areas ${pct(g.city_typical[0])}–${pct(g.city_typical[1])})` : `Same across ${city} in our data`}</span>
                  </span>
                  <span className="ml-auto shrink-0 rounded-full bg-card px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-sage-deep">For you</span>
                </li>
              ))}
            </ul>
          )}
          {women && !women.focus && <p className="mt-2 text-xs text-ink-soft">Women aged 15–59: {pct(women.share)} of residents.</p>}
          {prof.year && <p className="mt-2 text-xs text-ink-faint">In {city}, our age data is the same for most neighbourhoods. Read it as the city&apos;s age mix, not this street&apos;s.</p>}
        </section>
      )}

      {area?.band && (
        <section>
          <Heading icon="buildings">How built-up it is</Heading>
          <div className="rounded-2xl border border-line bg-card p-4">
            <Steps band={area.band} />
            <p className="mt-3 text-sm font-semibold">{area.label.split(":")[0].replace("the city", city)}</p>
            <p className="text-xs text-ink-soft">Taller or more tightly packed buildings, compared with the rest of {city}. A hint about the neighbourhood, not income.</p>
          </div>
        </section>
      )}

      <section>
        <Heading icon="sparkle">Premium brands nearby</Heading>
        <div className="flex items-center gap-3">
          <span className="font-hand text-4xl font-bold leading-none">{pr.count}</span>
          <span className="text-xs text-ink-soft">{pr.band ? `${cap(BAND_TEXT[pr.band])} for ${city}${pr.city_typical ? ` (most areas ${pr.city_typical[0]}–${pr.city_typical[1]})` : ""}.` : ""} A hint about spending, not income data.</span>
        </div>
        {pr.brands.length > 0 && <Chips items={pr.brands.slice(0, 10).map((b) => (b.count > 1 ? `${b.name} ×${b.count}` : b.name))} />}
      </section>

      <p className="text-[11px] text-ink-faint">
        {prof?.year ? `Ages: WorldPop ${prof.year} estimate (CC BY 4.0), at least 1 km around the pin.` : "Ages: Meta/CIESIN HRSL (2011 census ratios)."} Built-up level: EC JRC GHS-BUILT-H 2018. Places: open map data. None of this is a survey of real people.
      </p>
    </div>
  );
}

function AudienceRow({ a, city }: { a: Audience; city: string }) {
  const people = a.unit === "people";
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-line bg-card p-3">
      <IconBadge name={AUDIENCE_ICON[a.slug] ?? "people"} tone={people ? "sage" : "sky"} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-tight">
          {people ? <>About {formatPeople(a.value!)} residents</> : <>{a.value} {AUDIENCE_PLACES[a.slug] ?? a.name.toLowerCase()}</>}
          {a.relevance === "primary" && <span className="ml-1.5 align-middle text-[10px] font-bold uppercase tracking-wide text-sage-deep">key</span>}
        </p>
        <p className="text-xs leading-snug text-ink-soft">
          {!a.reliable ? `Rough: population data for ${city} has known errors` : people ? "Estimated from 2025 population data" : a.breakdown.slice(0, 3).map((b) => `${b.label} ${b.count}`).join(" · ")}
        </p>
      </div>
      {a.band && a.reliable && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${BAND_CHIP[a.band]}`}>{BAND_SHORT[a.band]}</span>}
    </li>
  );
}

// ---- Shops ------------------------------------------------------------------------------

function Shops({ result, t, shown, active, hover, selected, onHover, onSelect }: InsightProps & { t: Term }) {
  const { metrics: m } = result;
  const ch = m.chains;
  const enough = m.counts.direct + m.counts.indirect >= 5;
  return (
    <div className="space-y-7">
      {ch.competitors_total > 0 && (
        <section>
          <Heading icon="store">Big brands vs independents</Heading>
          <div className="flex items-center gap-4 rounded-2xl border border-line bg-card p-4">
            <Donut part={ch.chain_competitors} total={ch.competitors_total} label={`${ch.chain_competitors} of ${ch.competitors_total} belong to a brand`} />
            <div className="text-xs text-ink-soft">
              <p className="text-sm font-semibold text-ink">{ch.chain_competitors} of {ch.competitors_total} belong to a brand</p>
              <p className="mt-0.5">{ch.chain_competitors === 0 ? "All independent, as far as we can tell." : `The other ${ch.independent_competitors} look independent.`}</p>
            </div>
          </div>
          {ch.brands.length > 0 && <Chips items={ch.brands.map((b) => (b.count > 1 ? `${b.name} ×${b.count}` : b.name))} />}
        </section>
      )}

      {m.format_mix.length > 0 && enough && (
        <section>
          <Heading icon="overview">Kinds of shop: here vs {result.city.name}</Heading>
          <PairBars cityName={result.city.name} rows={m.format_mix.slice(0, 6).map((f) => ({ label: f.label, here: f.local_share, city: f.city_share }))} />
          {m.format_gaps.length > 0 && (
            <p className="mt-3 rounded-2xl bg-honey-wash px-3 py-2 text-xs text-honey-deep">
              <b>Rare here:</b> {m.format_gaps.map((g) => `${g.label.toLowerCase()} (${pct(g.local_share)} here, ${pct(g.city_share!)} in ${result.city.name})`).join("; ")}.
            </p>
          )}
        </section>
      )}

      <section>
        <Heading icon="list">On the map <span className="font-normal text-ink-soft">· {shown.length}</span></Heading>
        <BusinessList shown={shown} active={active} hover={hover} selected={selected} onHover={onHover} onSelect={onSelect} many={t.many} />
      </section>
    </div>
  );
}

// ---- Next steps -------------------------------------------------------------------------

function NextSteps({ result }: { result: Result }) {
  const items = buildChecklist(result);
  const [done, setDone] = useState<Set<number>>(new Set());
  const { coverage } = result;
  return (
    <div className="space-y-7">
      <section data-testid="checklist">
        <Heading icon="check">Before you decide <span className="font-normal text-ink-soft">· {done.size}/{items.length}</span></Heading>
        <ol className="space-y-2">
          {items.map((c, i) => (
            <li key={c}>
              <label className={`flex cursor-pointer gap-3 rounded-2xl border p-3 transition ${done.has(i) ? "border-sage bg-sage-wash" : "border-line bg-card hover:bg-cream"}`}>
                <input type="checkbox" className="peer sr-only" checked={done.has(i)}
                  onChange={() => setDone((d) => { const n = new Set(d); if (n.has(i)) n.delete(i); else n.add(i); return n; })} />
                <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 text-card peer-focus-visible:ring-2 peer-focus-visible:ring-sage ${done.has(i) ? "border-sage-deep bg-sage-deep" : "border-line"}`}>
                  {done.has(i) ? <Icon name="check" className="h-3.5 w-3.5" /> : <span className="text-[11px] font-bold text-ink-soft">{i + 1}</span>}
                </span>
                <span className={done.has(i) ? "text-ink-soft line-through" : ""}>{c}</span>
              </label>
            </li>
          ))}
        </ol>
      </section>

      <section>
        <Heading icon="shield">Can I trust this?</Heading>
        <p className="mb-2">We count places listed in open map data. Population is an estimate, not a census count.</p>
        <ul className="list-disc space-y-1 pl-4 text-ink-soft">{coverage.notes.slice(0, 3).map((n) => <li key={n}>{n}</li>)}</ul>
        <p className="mb-1 mt-4 font-semibold">What we can&apos;t tell you</p>
        <ul className="list-disc space-y-1 pl-4 text-ink-soft">{result.data_gaps.map((g) => <li key={g}>{g}</li>)}</ul>
        <p className="mt-3 text-[11px] text-ink-faint">{coverage.attribution} Dataset release {coverage.dataset_release ?? "unknown"}.</p>
      </section>
    </div>
  );
}

// ============================================================================================
// Shared bits
// ============================================================================================

function Heading({ icon, children }: { icon: IconName; children: React.ReactNode }) {
  return <h3 className="mb-3 flex items-center gap-2 text-sm font-bold"><Icon name={icon} className="h-4 w-4 text-ink-soft" />{children}</h3>;
}

function Chips({ items }: { items: string[] }) {
  return <ul className="mt-3 flex flex-wrap gap-1.5">{items.map((x) => <li key={x} className="rounded-full border border-line bg-card px-2.5 py-1 text-xs">{x}</li>)}</ul>;
}

const Parts = ({ parts }: { parts: Part[] }) => parts.map((x, i) => (typeof x === "string" ? x : <Num key={i} value={x.n} approx={x.approx} />));

/** Position on a fewer / normal / more scale. The note above says the same in words. */
function Meter({ at, labels }: { at: number; labels: boolean }) {
  return (
    <div className="mt-2.5" aria-hidden>
      <div className="relative flex gap-0.5">
        <span className="h-1.5 flex-1 rounded-l-full bg-line" /><span className="h-1.5 flex-1 bg-sage/50" /><span className="h-1.5 flex-1 rounded-r-full bg-line" />
        <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-ink transition-[left] duration-500 motion-reduce:transition-none"
          style={{ left: `${Math.min(0.98, Math.max(0.02, at)) * 100}%` }} />
      </div>
      {labels && <div className="mt-1 grid grid-cols-3 text-[11px] text-ink-soft"><span>fewer</span><span className="text-center">normal</span><span className="text-right">more</span></div>}
    </div>
  );
}

function Compare({ here, city, cityName, one }: { here: number; city: number; cityName: string; one: string }) {
  const max = Math.max(here, city);
  return (
    <div className="mt-3 grid grid-cols-[auto_1fr_auto] items-center gap-x-2.5 gap-y-1.5 text-xs" title={`People for each ${one}`}>
      {[{ label: "Here", v: here, cls: "bg-sage-deep" }, { label: `${cityName} average`, v: city, cls: "bg-ink-faint/50" }].map((b) => (
        <div key={b.label} className="contents">
          <span className="text-ink-soft">{b.label}</span>
          <span><span className={`block h-2 rounded-r ${b.cls} transition-[width] duration-500 motion-reduce:transition-none`} style={{ width: `${Math.max(1, (b.v / max) * 100)}%` }} /></span>
          <span className="text-right tabular-nums">{formatPeople(b.v)}</span>
        </div>
      ))}
    </div>
  );
}

function Note({ i }: { i: Insight }) {
  const e = EVIDENCE[i.evidence_status];
  return (
    <li className="rounded-2xl border border-line bg-card p-3">
      <span title={e.hint} className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${e.cls}`}>{e.label}</span>
      <p className="mt-1.5 text-sm font-semibold leading-snug">{i.title}</p>
      <p className="mt-0.5 text-xs text-ink-soft">{i.description}</p>
    </li>
  );
}

function BusinessList({ shown, active, hover, selected, onHover, onSelect, many }: Pick<InsightProps, "shown" | "active" | "hover" | "selected" | "onHover" | "onSelect"> & { many: string }) {
  const list = useRef<HTMLUListElement>(null);

  // Hovering a dot scrolls only the list; clicking one also brings the list itself into view.
  useEffect(() => {
    const ul = list.current;
    const row = hover?.from === "map" ? findRow(ul, hover.biz.id) : null;
    if (ul && row) ul.scrollTop = row.offsetTop - (ul.clientHeight - row.clientHeight) / 2;
  }, [hover]);
  useEffect(() => {
    if (selected?.from === "map") findRow(list.current, selected.biz.id)?.scrollIntoView({ block: "center" });
  }, [selected]);

  if (!shown.length) return <p className="text-ink-soft">Nothing to show. Turn on {many} or another group under &quot;Show on the map&quot;, or try a wider circle.</p>;
  return (
    <ul ref={list} className="relative max-h-[26rem] overflow-y-auto rounded-2xl border border-line bg-card p-1 text-xs" onMouseLeave={() => onHover(null)} data-testid="businesses">
      {shown.map((b) => <Row key={b.id} b={b} active={b.id === active?.id} onHover={onHover} onSelect={onSelect} />)}
    </ul>
  );
}

function findRow(ul: HTMLUListElement | null, id: string) {
  return ul?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`) ?? null;
}

// Memoised, fixed height and skipped by layout when off-screen: a 2 km radius can hold many hundreds.
const Row = memo(function Row({ b, active, onHover, onSelect }: { b: Biz; active: boolean; onHover: (b: Biz | null) => void; onSelect: (b: Biz) => void }) {
  return (
    <li data-id={b.id} data-active={active || undefined} className="h-12 [contain-intrinsic-size:auto_3rem] [content-visibility:auto]">
      <button
        className={`flex h-full w-full flex-col justify-center rounded-xl px-2 text-left ${active ? "bg-sage-wash" : "hover:bg-cream"}`}
        onMouseEnter={() => onHover(b)} onFocus={() => onHover(b)} onBlur={() => onHover(null)} onClick={() => onSelect(b)}
      >
        <span className="flex w-full items-center gap-1.5">
          <Dot rel={b.relationship} />
          <span className="min-w-0 flex-1 truncate font-semibold">{b.name}</span>
          <span className="shrink-0 text-ink-faint">{b.distance_m} m</span>
        </span>
        <span className="w-full truncate pl-4 text-ink-faint">{humanType(b.place_type)}{b.phone ? ` · ${b.phone}` : ""}</span>
      </button>
    </li>
  );
});

function Dot({ rel }: { rel: Rel }) {
  return <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: REL[rel].color }} />;
}

/** A number that counts from its previous value to the new one. */
function Num({ value, approx }: { value: number; approx?: boolean }) {
  const [now, setNow] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    const ms = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 450;
    const t0 = performance.now();
    let raf = requestAnimationFrame(function tick(t) {
      const k = Math.min(1, Math.max(0, (t - t0) / ms));
      from.current = k === 1 ? value : start + (value - start) * (1 - (1 - k) ** 3);
      setNow(from.current);
      if (k < 1) raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className="tabular-nums">{approx ? formatPeople(now) : Math.round(now).toLocaleString("en-IN")}</span>;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const pct = (x: number) => `${Math.round(x * 100)}%`;
