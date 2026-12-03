"use client";

import { memo, useEffect, useRef, useState } from "react";
import { formatPeople } from "@/lib/analysis/insights";
import type { EvidenceStatus, Insight } from "@/lib/analysis/types";
import { AUDIENCE_PLACES, term } from "@/lib/plain";
import { humanType, REL, type Biz, type Focus, type Rel, type Result } from "./shared";
import { buildChecklist, buildSummary, type Part, type Row as SummaryRow } from "./summary";

const EVIDENCE: Record<EvidenceStatus, { label: string; hint: string; cls: string }> = {
  observed_fact: { label: "Counted", hint: "Counted directly from the data", cls: "bg-sage-wash text-sage-deep" },
  inferred_pattern: { label: "Our reading", hint: "What the numbers suggest to us", cls: "bg-sky-wash text-sky-deep" },
  hypothesis: { label: "Worth checking", hint: "Might be true: check it in person", cls: "bg-honey-wash text-honey-deep" },
};
// Already said by the headline and the rows above.
const IN_SUMMARY = new Set(["people_per_shop_pattern", "opportunity_hypothesis", "data_quality"]);

type Props = {
  result: Result;
  /** Neighbourhood name when the user picked one. */
  place: string | null;
  /** A newer request is running; these are the previous numbers. */
  updating: boolean;
  visible: Record<Rel, boolean>;
  onToggleRel: (r: Rel) => void;
  shown: Biz[];
  active: Biz | null;
  hover: Focus | null;
  selected: Focus | null;
  listOpen: boolean;
  onListOpen: (open: boolean) => void;
  onHover: (b: Biz | null) => void;
  onSelect: (b: Biz) => void;
};

export default function Results(p: Props) {
  const { result, visible, shown } = p;
  const { metrics: m, coverage } = result;
  const t = term(result.category.slug, result.category.name);
  const summary = buildSummary(result);
  const notes = result.insights.filter((i) => i.evidence_status !== "observed_fact" && !IN_SUMMARY.has(i.insight_type));
  return (
    <div className={`mt-5 space-y-6 transition-opacity ${p.updating ? "opacity-50" : ""}`} aria-busy={p.updating}>
      <section data-testid="summary">
        <p className="text-xs text-ink-soft">Opening a {t.one} {p.place ? `in ${p.place}` : "at your pin"}, {result.city.name}</p>
        <h2 className="mt-1 font-hand text-3xl font-semibold leading-tight">{summary.headline}</h2>
        <p className="mt-1.5 text-ink-soft">{summary.meaning}</p>
        <ul className="mt-4 divide-y divide-line rounded-2xl border border-line bg-card px-4">
          {summary.rows.map((r, i) => <Line key={r.key} row={r} one={t.one} first={i === 0} />)}
        </ul>
        <p className="mt-2 text-xs text-ink-soft">{summary.caution}</p>
      </section>

      <section>
        <h2 className="mb-2 text-xs font-semibold text-ink-soft">Show on the map</h2>
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(REL) as Rel[]).filter((r) => r === "direct" || m.counts[r] > 0).map((r) => (
            <label key={r} title={REL[r].hint}
              className={`relative flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition has-focus-visible:ring-2 has-focus-visible:ring-sage ${visible[r] ? "border-ink-soft bg-card font-semibold" : "border-line text-ink-soft hover:bg-cream"}`}>
              <input type="checkbox" className="sr-only" checked={visible[r]} onChange={() => p.onToggleRel(r)} />
              <Dot rel={r} />
              {r === "direct" ? t.many.charAt(0).toUpperCase() + t.many.slice(1) : REL[r].label}
              <span className="tabular-nums">{m.counts[r]}</span>
            </label>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-sage-wash p-4" data-testid="checklist">
        <h2 className="font-hand text-2xl font-semibold leading-none">Before you decide</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-4 marker:text-ink-soft">
          {buildChecklist(result).map((c) => <li key={c}>{c}</li>)}
        </ol>
      </section>

      <div className="divide-y divide-line border-y border-line">
        <Section title="See the list" note={shown.length} open={p.listOpen} onOpen={p.onListOpen}>
          {p.listOpen && <BusinessList {...p} />}
        </Section>

        {notes.length > 0 && (
          <Section title="Good to know" note={notes.length}>
            <ul className="space-y-4">{notes.map((i) => <Note key={i.insight_type} i={i} />)}</ul>
          </Section>
        )}

        <Section title="Who comes here">
          <ul className="space-y-3">
            {m.audiences.filter((a) => a.value !== null).map((a) => (
              <li key={a.slug}>
                <span className="font-semibold">
                  {a.unit === "people" ? `About ${formatPeople(a.value!)} people live here` : `${a.value} ${AUDIENCE_PLACES[a.slug] ?? a.name.toLowerCase()}`}
                </span>
                <span className="block text-xs text-ink-soft">
                  {!a.reliable ? `Don't rely on this number: the population data for ${result.city.name} has known errors.`
                    : a.breakdown.slice(0, 4).map((b) => `${b.label}: ${b.count}`).join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </Section>

        {m.format_mix.length > 0 && (
          <Section title="Big brands and shop types">
            <p className="mb-3">
              {m.chains.competitors_total === 0 ? `No ${t.many} found here.`
                : m.chains.chain_competitors === 0 ? `We didn't spot any big brands among the ${m.chains.competitors_total} here.`
                : `${m.chains.chain_competitors} of ${m.chains.competitors_total} belong to a brand: ${m.chains.brands.map((b) => (b.count > 1 ? `${b.name} (${b.count})` : b.name)).join(", ")}.`}
            </p>
            {/* Shares of a handful of shops mean nothing. */}
            {m.counts.direct + m.counts.indirect >= 5 && <table className="w-full text-xs">
              <thead><tr className="text-left text-ink-soft"><th className="pb-1 font-normal">Type</th><th className="pb-1 text-right font-normal">Here</th><th className="pb-1 text-right font-normal">Share here</th><th className="pb-1 text-right font-normal">{result.city.name}</th></tr></thead>
              <tbody className="tabular-nums">
                {m.format_mix.slice(0, 6).map((f) => (
                  <tr key={f.source_category} className="border-t border-line">
                    <td className="py-1.5">{f.label}</td><td className="text-right">{f.count}</td>
                    <td className="text-right">{Math.round(f.local_share * 100)}%</td>
                    <td className="text-right text-ink-soft">{f.city_share == null ? "–" : `${Math.round(f.city_share * 100)}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>}
          </Section>
        )}

        <Section title="Can I trust this?">
          <p className="mb-2">We count places listed in open map data. Population is an estimate, not a census count.</p>
          <ul className="list-disc space-y-1 pl-4 text-ink-soft">{coverage.notes.slice(0, 3).map((n) => <li key={n}>{n}</li>)}</ul>
          <p className="mb-1 mt-3 font-semibold">What we can&apos;t tell you</p>
          <ul className="list-disc space-y-1 pl-4 text-ink-soft">{result.data_gaps.map((g) => <li key={g}>{g}</li>)}</ul>
          <p className="mt-3 text-[11px] text-ink-faint">{coverage.attribution} Dataset release {coverage.dataset_release ?? "unknown"}.</p>
        </Section>
      </div>
    </div>
  );
}

function Line({ row, one, first }: { row: SummaryRow; one: string; first: boolean }) {
  return (
    <li className="py-3.5" data-testid={`row-${row.key}`}>
      <p className="text-base font-semibold leading-snug"><Parts parts={row.parts} /></p>
      {row.note && <p className="text-xs text-ink-soft">{row.note}</p>}
      {row.meter !== undefined && <Meter at={row.meter} labels={first} />}
      {row.compare && <Compare {...row.compare} one={one} />}
    </li>
  );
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
    <div className="mt-2 grid grid-cols-[auto_1fr_auto] items-center gap-x-2.5 gap-y-1.5 text-xs" title={`People for each ${one}`}>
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
    <li>
      <span title={e.hint} className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${e.cls}`}>{e.label}</span>
      <p className="mt-1.5 font-semibold">{i.title}</p>
      <p className="mt-0.5 text-ink-soft">{i.description}</p>
    </li>
  );
}

function BusinessList({ shown, active, hover, selected, onHover, onSelect }: Props) {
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

  if (!shown.length) return <p className="text-ink-soft">Nothing to list. Turn on another group under &quot;Show on the map&quot;, or try a wider circle.</p>;
  return (
    <ul ref={list} className="relative max-h-96 overflow-y-auto text-xs" onMouseLeave={() => onHover(null)} data-testid="businesses">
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
        className={`flex h-full w-full flex-col justify-center rounded-lg px-2 text-left ${active ? "bg-sage-wash" : ""}`}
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

type SectionProps = { title: string; note?: React.ReactNode; open?: boolean; onOpen?: (open: boolean) => void; children: React.ReactNode };

/** Collapsed by default. Pass open + onOpen to control it; otherwise the browser keeps the state. */
function Section({ title, note, open, onOpen, children }: SectionProps) {
  return (
    <details className="group" open={open} onToggle={onOpen && ((e) => onOpen(e.currentTarget.open))}>
      <summary className="flex cursor-pointer list-none items-center gap-2 py-3 [&::-webkit-details-marker]:hidden">
        <h2 className="flex-1 text-base font-semibold">{title}</h2>
        {note !== undefined && <span className="text-xs text-ink-faint">{note}</span>}
        <svg viewBox="0 0 12 12" className="h-3 w-3 text-ink-faint transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden><path d="M2 4l4 4 4-4" /></svg>
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  );
}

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
