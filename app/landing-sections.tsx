"use client";

import type { ReactNode } from "react";
import { Icon, type IconName } from "./explore/icons";
import type { City } from "./explore/shared";

/** Scroll back up to the sentence and put the keyboard on its first choice. */
export function toStart() {
  const form = document.getElementById("start");
  form?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
  form?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
}

const WRAP = "relative mx-auto max-w-6xl px-5";
const H2 = "font-hand text-5xl font-semibold leading-none text-balance sm:text-6xl";
const INTRO = "mt-3 max-w-xl text-lg text-ink-soft";

/** Everything below the hero: what you get, how it works, the data, cities, questions. */
export function LandingMore({ cities, onCity, cityIcon }: { cities: City[] | null; onCity: (slug: string) => void; cityIcon: (slug: string) => IconName }) {
  return (
    <>
      <See />
      <How />
      <Honest />
      <Cities cities={cities} onCity={onCity} cityIcon={cityIcon} />
      <Questions />
      <Closing />
      <footer className={`${WRAP} flex flex-wrap items-baseline justify-between gap-3 py-8 text-sm text-ink-faint`}>
        <span className="font-hand text-2xl font-semibold text-sage-deep">LocalScout</span>
        <span>Places: Overture Maps Foundation, © OpenStreetMap contributors · People: WorldPop (CC BY 4.0)</span>
      </footer>
    </>
  );
}

// ---- What you'll see ------------------------------------------------------------------------

function See() {
  return (
    <section id="see" className={`${WRAP} py-16 sm:py-24`}>
      <h2 className={H2}>Three things you&apos;d usually find out on foot</h2>
      <p className={INTRO}>Pick a spot and a walking distance. LocalScout puts what&apos;s around it on one map, in plain words.</p>
      <div className="mt-10 grid gap-4 md:grid-cols-3">
        <Feature title="Shops like yours, and shops that help" art={<ShopsArt />}>
          Shops like yours in clay, and neighbours that bring you customers in blue, like a juice bar next to a gym.
        </Feature>
        <Feature title="Who's around" art={<PeopleArt />}>
          How many people live within walking distance and roughly how old they are, plus offices, schools and places visitors come to.
        </Feature>
        <Feature title="Areas worth a visit" art={<AreasArt />}>
          No spot yet? We point out pockets with plenty of people and fewer shops like yours, numbered so you can plan a walk.
        </Feature>
      </div>
      <p className="mt-4 text-xs text-ink-faint">Drawings with example numbers.</p>
    </section>
  );
}

function Feature({ title, art, children }: { title: string; art: ReactNode; children: ReactNode }) {
  return (
    <article className="flex flex-col rounded-[1.75rem] border border-line bg-card p-3 pb-5">
      <div className="relative h-48 overflow-hidden rounded-[1.25rem] bg-[#f3efe6]">{art}</div>
      <h3 className="mx-2 mt-4 text-lg font-bold leading-snug">{title}</h3>
      <p className="mx-2 mt-1 text-[15px] text-ink-soft">{children}</p>
    </article>
  );
}

function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const r2 = seeded(3);
const MINI_DOTS = Array.from({ length: 11 }, (_, i) => {
  const a = r2() * 6.283, d = 18 + r2() * 56;
  return { x: Math.round(160 + Math.cos(a) * d * 1.3), y: Math.round(92 + Math.sin(a) * d * 0.8), mine: i < 6 };
});
const HEXES = (() => {
  const r = seeded(11), R = 18, W = R * Math.sqrt(3), out: { pts: string; o: number }[] = [];
  for (let row = 0; row < 8; row++) for (let q = 0; q < 11; q++) {
    const cx = q * W + (row % 2 ? W / 2 : 0) - 6, cy = row * R * 1.5 - 4, v = r();
    const pts = Array.from({ length: 6 }, (_, k) => {
      const a = (Math.PI / 180) * (60 * k - 30);
      return `${(cx + R * Math.cos(a)).toFixed(1)},${(cy + R * Math.sin(a)).toFixed(1)}`;
    }).join(" ");
    out.push({ pts, o: +(v * v * 0.55 + 0.05).toFixed(2) });
  }
  return out;
})();

function ShopsArt() {
  return (
    <svg viewBox="0 0 320 190" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <g fill="#ebe5d8">{[0, 1, 2, 3].flatMap((row) => [0, 1, 2, 3, 4, 5].map((c) => <rect key={`${row}-${c}`} x={c * 56 + 4} y={row * 48 + 4} width="46" height="38" rx="7" />))}</g>
      <path d="M-10 118 C 90 100, 200 132, 330 104" stroke="#fffdf9" strokeWidth="10" fill="none" />
      <ellipse cx="160" cy="92" rx="96" ry="62" fill="#7f9b86" fillOpacity="0.1" stroke="#5e7a66" strokeWidth="1.5" strokeDasharray="4 4" />
      {MINI_DOTS.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r="6.5" fill={d.mine ? "#c7705f" : "#7f9cb8"} stroke="#fffdf9" strokeWidth="2" />)}
      <path d="M160 98s-11-10-11-19a11 11 0 0122 0c0 9-11 19-11 19z" fill="#5e7a66" stroke="#fffdf9" strokeWidth="2" />
      <g fontSize="12" fontWeight="700" fill="#6f6a61" paintOrder="stroke" stroke="#f3efe6" strokeWidth="4">
        <circle cx="16" cy="174" r="5" fill="#c7705f" stroke="none" /><text x="26" y="178">like yours</text>
        <circle cx="106" cy="174" r="5" fill="#7f9cb8" stroke="none" /><text x="116" y="178">bring customers</text>
      </g>
    </svg>
  );
}

const AGES: [string, number][] = [["0–14", 22], ["15–24", 19], ["25–44", 36], ["45–64", 17], ["65+", 6]];

function PeopleArt() {
  return (
    <div className="absolute inset-0 flex flex-col bg-sage-wash px-5 py-4">
      <p className="text-sm text-ink-soft"><b className="font-hand text-4xl font-bold leading-none text-ink">≈ 48,000</b>{" "}people within 1 km</p>
      <ul className="mt-2 space-y-1.5">
        {AGES.map(([label, pct]) => (
          <li key={label} className="grid grid-cols-[3.2rem_minmax(0,1fr)_2.2rem] items-center gap-2 text-xs text-ink-soft">
            <span>{label}</span>
            <span className="h-2.5 rounded-full bg-card/80"><span className={`block h-full rounded-full ${label === "25–44" ? "bg-sage-deep" : "bg-sage"}`} style={{ width: `${(pct / 36) * 100}%` }} /></span>
            <span className="text-right tabular-nums">{pct}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AreasArt() {
  return (
    <svg viewBox="0 0 320 190" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
      {HEXES.map((h, i) => <polygon key={i} points={h.pts} fill="#5e7a66" fillOpacity={h.o} stroke="#f3efe6" strokeWidth="2" />)}
      {[[90, 60, 1], [214, 118, 2], [262, 52, 3]].map(([x, y, k]) => (
        <g key={k}>
          <circle cx={x} cy={y} r="14" fill="#5e7a66" stroke="#fffdf9" strokeWidth="2.5" />
          <text x={x} y={y + 5} textAnchor="middle" fontSize="14" fontWeight="800" fill="#fffdf9">{k}</text>
        </g>
      ))}
    </svg>
  );
}

// ---- How it works ---------------------------------------------------------------------------

const STOPS: [IconName, string, string][] = [
  ["store", "Tell us your shop and city", "Nine everyday businesses, from kirana stores to clinics, in Delhi NCR, Pune and Bengaluru."],
  ["pin", "Drop a pin, or let us suggest", "Search a neighbourhood or landmark, use where you are, or open the map of areas worth a visit."],
  ["check", "See the street, then go and check", "Shops, people, how the spot compares with the rest of the city, and a short list of things to check in person."],
];

function How() {
  return (
    <section id="how" className={`${WRAP} pb-16 sm:pb-24`}>
      <h2 className={H2}>From an idea to a short list in a few minutes</h2>
      <p className={INTRO}>No account and nothing to fill in. Your choices live in the page link, so you can send a spot to a partner or family.</p>
      <ol className="relative mt-10 grid gap-8 md:grid-cols-3 md:gap-6">
        {/* the walking route that joins the stops */}
        <span aria-hidden className="absolute bottom-10 left-7 top-7 border-l-2 border-dashed border-sage md:bottom-auto md:left-7 md:right-[calc((100%-3rem)/3-28px)] md:top-7 md:border-l-0 md:border-t-2" />
        {STOPS.map(([icon, title, text], i) => (
          <li key={title} className="relative grid grid-cols-[3.5rem_minmax(0,1fr)] gap-4 md:block">
            <span className={`grid h-14 w-14 place-items-center rounded-full border-2 ${i === STOPS.length - 1 ? "border-sage-deep bg-sage-deep text-card" : "border-sage bg-card text-sage-deep"}`}>
              <Icon name={icon} className="h-6 w-6" />
            </span>
            <span className="md:mt-4 md:block">
              <h3 className="text-lg font-bold">{title}</h3>
              <p className="mt-1 max-w-xs text-[15px] text-ink-soft">{text}</p>
            </span>
          </li>
        ))}
      </ol>

      {/* Clickable walkthrough of the real app, hosted on Guideless. */}
      <figure className="mt-14">
        <figcaption className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <span className="font-hand text-4xl font-semibold leading-none">See it in action</span>
          <span className="text-sm text-ink-soft">A short walkthrough: finding a spot for a café</span>
        </figcaption>
        <div className="overflow-hidden rounded-[2rem] border border-line bg-card p-2 shadow-[0_18px_50px_rgb(61_58_53/0.08)]">
          <iframe
            src="https://guideless.ai/share/explore-cafe-locations-in-localscout-mkFC0KwdtOj9/embed"
            title="Explore café locations in LocalScout"
            allowFullScreen
            loading="lazy"
            className="block aspect-[1008/720] w-full rounded-[1.5rem] border-0 [color-scheme:light]"
          />
        </div>
      </figure>
    </section>
  );
}

// ---- The data, honestly ---------------------------------------------------------------------

const SOURCES: [string, string, string][] = [
  ["Overture Maps & OpenStreetMap", "Where shops, offices, schools and other places are.", "Small or very new shops can be missing."],
  ["WorldPop", "How many people live in each small square of the city, and their age groups.", "In some cities ages are a city-wide mix, and we say so on the page."],
  ["GHS built-up height", "How built-up an area is, as a rough sign of density.", "Not a count of floors or flats."],
  ["Your own visit", "Rent, footfall at different hours, the landlord, the mood of the street.", "Still the most important part."],
];

function Honest() {
  return (
    <section id="data" className="bg-cream py-16 sm:py-24">
      <div className={`${WRAP} grid items-start gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16`}>
        <div>
          <h2 className={H2}>Honest about what it can and can&apos;t tell you</h2>
          <p className={INTRO}>Every number comes from open data you can check yourself. We&apos;d rather you walk the street with better questions than trust a score.</p>
          <ul className="mt-6 space-y-3">
            {([
              [true, "Counts what's already on the map, and how far away it is"],
              [true, "Compares the spot with the rest of the city"],
              [false, "Doesn't predict whether your shop will succeed"],
              [false, "Can't see shops that aren't on any map yet"],
            ] as [boolean, string][]).map(([ok, text]) => (
              <li key={text} className="flex items-start gap-3">
                <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${ok ? "bg-sage-wash text-sage-deep" : "bg-clay-wash text-rose-deep"}`} aria-label={ok ? "Does" : "Doesn't"}>{ok ? "✓" : "✕"}</span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <dl className="overflow-hidden rounded-[1.75rem] border border-line bg-card">
          {SOURCES.map(([name, what, note], i) => (
            <div key={name} className={`grid gap-1 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] sm:gap-5 ${i ? "border-t border-line" : ""}`}>
              <dt className="font-bold">{name}</dt>
              <dd className="text-[15px] text-ink-soft">{what} <span className="block text-sm text-ink-faint">{note}</span></dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

// ---- Cities ---------------------------------------------------------------------------------

function Cities({ cities, onCity, cityIcon }: { cities: City[] | null; onCity: (slug: string) => void; cityIcon: (slug: string) => IconName }) {
  return (
    <section id="cities" className={`${WRAP} py-16 sm:py-24`}>
      <h2 className={H2}>Cities we cover</h2>
      <p className={INTRO}>We add a city once its maps are complete enough to be useful. More are on the way.</p>
      <ul className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cities?.map((c) => (
          <li key={c.slug}>
            <button type="button" onClick={() => { onCity(c.slug); toStart(); }}
              className="group flex h-full w-full flex-col items-start gap-3 rounded-3xl border border-line bg-card p-5 text-left transition hover:-translate-y-0.5 hover:border-sage focus-visible:outline-2 focus-visible:outline-sage motion-reduce:hover:translate-y-0">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-cream text-ink transition group-hover:bg-sage-wash group-hover:text-sage-deep"><Icon name={cityIcon(c.slug)} className="h-7 w-7" /></span>
              <span><span className="block font-hand text-3xl font-semibold leading-none">{c.name}</span><span className="text-sm text-ink-soft">{c.state}</span></span>
              <span className="mt-auto flex items-center gap-1 text-sm font-semibold text-sage-deep">Start here <Icon name="arrow" className="h-4 w-4 transition group-hover:translate-x-0.5" /></span>
            </button>
          </li>
        )) ?? [0, 1, 2].map((i) => <li key={i} className="h-44 animate-pulse rounded-3xl bg-cream" />)}
        <li className="flex flex-col justify-center rounded-3xl border border-dashed border-line p-5">
          <span className="font-hand text-3xl font-semibold leading-none text-ink-faint">Your city?</span>
          <span className="mt-1 text-sm text-ink-soft">More cities are coming.</span>
        </li>
      </ul>
    </section>
  );
}

// ---- Questions ------------------------------------------------------------------------------

const FAQ: [string, string][] = [
  ["Is it really free?", "Yes. No sign-up and no card. The data is open, so looking at it costs nothing."],
  ["Will it tell me where to open?", "It shows you where to look and what to check. The decision stays yours, after you've visited the area."],
  ["Why is a shop I know missing?", "We only see what's on open maps. Small or very new shops are sometimes not there yet, so always walk the street."],
  ["Do you keep my location or searches?", "No account, nothing saved. If you use your location, it only moves the map. Your choices live in the page link."],
  ["My business isn't in the list.", "We started with nine everyday businesses. Pick the closest one for now."],
  ["How accurate are the people numbers?", "They're estimates from satellite and census data, shown as rough numbers on purpose. Good for comparing areas, not for counting heads."],
];

function Questions() {
  return (
    <section id="faq" className={`${WRAP} pb-16 sm:pb-24`}>
      <h2 className={H2}>Questions people ask</h2>
      <div className="mt-8 grid gap-x-12 md:grid-cols-2">
        {[FAQ.slice(0, 3), FAQ.slice(3)].map((col, c) => (
          <div key={c}>
            {col.map(([q, a], i) => (
              <details key={q} open={c === 0 && i === 0} className="group border-t border-line">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-[17px] font-bold focus-visible:outline-2 focus-visible:outline-sage [&::-webkit-details-marker]:hidden">
                  {q}
                  <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sage-wash text-lg leading-none text-sage-deep transition group-open:rotate-45">+</span>
                </summary>
                <p className="pb-4 pr-10 text-ink-soft">{a}</p>
              </details>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

// ---- Closing --------------------------------------------------------------------------------

function Closing() {
  return (
    <section className="bg-sage-deep py-14 text-card sm:py-16">
      <div className={`${WRAP} flex flex-wrap items-center justify-between gap-6`}>
        <div>
          <h2 className="font-hand text-5xl font-semibold leading-none sm:text-6xl">Have a spot in mind?</h2>
          <p className="mt-2 text-lg text-card/85">See what&apos;s around it before you spend a rupee.</p>
        </div>
        <button type="button" onClick={toStart}
          className="group flex min-h-12 items-center gap-2 rounded-2xl bg-card px-6 font-bold text-ink transition hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-card">
          Start with your shop <Icon name="arrow" className="h-4 w-4 transition group-hover:translate-x-1" />
        </button>
      </div>
    </section>
  );
}
