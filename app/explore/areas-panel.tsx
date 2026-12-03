"use client";

import { formatPeople } from "@/lib/analysis/insights";
import { AUDIENCE_PLACES, joinWords, walkMinutes, type Term } from "@/lib/plain";
import { HEAT, type Areas, type Pick } from "./shared";

/** "Where should I look?": the numbered suggestions that match the pins on the map. */
export function AreasPanel({ areas, failed, t, cityName, limited, activePick, onHover, onChoose }: {
  areas: Areas | null; failed: boolean; t: Term; cityName: string; limited: boolean;
  activePick: number | null; onHover: (i: number | null) => void; onChoose: (p: Pick) => void;
}) {
  if (failed) return <p className="mt-6 rounded-2xl border border-dashed border-line bg-card px-4 py-3 text-ink-soft">We couldn&apos;t load suggestions for {cityName}. You can still search above or tap the map.</p>;
  if (!areas) return <p role="status" className="mt-6 font-hand text-xl text-ink-soft">looking for areas…</p>;
  const places = joinWords(areas.basis_audiences.map((a) => AUDIENCE_PLACES[a] ?? a));
  return (
    <section className="mt-6" data-testid="areas">
      <h2 className="font-hand text-3xl font-semibold leading-none">Areas worth a visit</h2>
      <p className="mt-2 text-ink-soft">
        {areas.basis === "residents" ? "Plenty of people live in these areas" : `These areas have plenty of ${places}`}, but fewer {t.many} than you&apos;d expect.
      </p>
      <ol className="mt-4 space-y-2">
        {areas.picks.map((p, i) => (
          <li key={p.name}>
            <button onClick={() => onChoose(p)} onMouseEnter={() => onHover(i)} onMouseLeave={() => onHover(null)} onFocus={() => onHover(i)} onBlur={() => onHover(null)}
              className={`flex w-full gap-3 rounded-2xl border p-3 text-left transition ${activePick === i ? "border-sage bg-sage-wash" : "border-line bg-card"}`}>
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sage-deep text-sm font-semibold text-card">{i + 1}</span>
              <span>
                <span className="block text-base font-semibold">{p.name}</span>
                <span className="block text-ink-soft">
                  {areas.basis === "residents" ? `About ${formatPeople(p.demand)} people` : `${p.demand} places that bring people`}, {p.shops === 0 ? `no ${t.many} that we know of` : `${p.shops} ${p.shops === 1 ? t.one : t.many}`}.
                </span>
                <span className="block text-xs text-ink-faint">Areas this busy usually have about {p.typical_shops}.</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
      {areas.picks.length === 0 && <p className="mt-3 text-ink-soft">Nothing stands out in {cityName}. Tap a dark area on the map to look closer.</p>}
      <p className="mt-3 text-xs text-ink-soft">
        Counted within 1 km, about a {walkMinutes(areas.radius_m)} min walk. A place to start looking, not a promise that a shop will do well.
        {limited && ` Many small ${t.many} aren't listed online, so there are probably more than we show.`}
      </p>
    </section>
  );
}

/** Map key. Highlights the shade under the mouse and says it in words. */
export function HeatLegend({ t, basis, level }: { t: Term; basis: Areas["basis"]; level: number | null }) {
  const thing = basis === "residents" ? "people" : "busy places";
  const words = ["Not enough data here", `Few ${thing} for each ${t.one}`, "A little below the middle", "A little above the middle", `Most ${thing} for each ${t.one}`];
  return (
    <div className="pointer-events-none absolute left-2 top-2 z-[1] w-44 rounded-xl border border-line bg-card/95 p-2.5 md:w-60 md:p-3 text-xs text-ink-soft" data-testid="legend">
      <p className="font-semibold text-ink">{basis === "residents" ? "People" : "Busy places"} for each {t.one}</p>
      <div className="mt-2 flex gap-0.5" aria-hidden>
        {HEAT.slice(1).map((c, i) => <span key={c} className={`h-2.5 flex-1 rounded-sm ${level === i + 1 ? "ring-2 ring-ink" : ""}`} style={{ background: c, opacity: 0.75 }} />)}
      </div>
      <p className="mt-1 flex justify-between"><span>fewer</span><span>more</span></p>
      <p className="mt-1.5 flex items-center gap-1.5">
        <span className={`h-2.5 w-5 rounded-sm bg-[repeating-linear-gradient(135deg,#a29b8f_0_1px,transparent_1px_4px)] ${level === 0 ? "ring-2 ring-ink" : ""}`} aria-hidden />
        not enough data
      </p>
      <p className="mt-1.5 hidden md:block">{level === null ? "Move over the map to read a colour." : <span className="font-semibold text-ink">{words[level]}</span>}</p>
    </div>
  );
}
