"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { TERMS, term } from "@/lib/plain";
import { Icon, IconBadge, type IconName, type Tone } from "./explore/icons";
import { viewQuery, type City, type Point } from "./explore/shared";
import { LocateButton, PlaceSearch } from "./place-search";
import { LandingMore } from "./landing-sections";
import { Picker, type PickOption } from "./picker";

/** One line under each business type in the picker. */
export const HINT: Record<string, { hint: string; tone: Tone }> = {
  "kirana-grocery": { hint: "Daily needs", tone: "sage" },
  "stationery-books": { hint: "Students & offices", tone: "sky" },
  "salon-personal-care": { hint: "Hair & beauty", tone: "clay" },
  "gym-fitness": { hint: "Fitness", tone: "clay" },
  "coaching-tuition": { hint: "Classes & tutors", tone: "sky" },
  "cafe-restaurant": { hint: "Food & drink", tone: "honey" },
  pharmacy: { hint: "Medicines", tone: "sage" },
  "clothing-footwear": { hint: "Fashion", tone: "honey" },
  "clinic-diagnostic": { hint: "Doctors & tests", tone: "sky" },
};

export function cityIcon(slug: string): IconName {
  const k = `city-${slug}`;
  return (k === "city-delhi-ncr" || k === "city-pune" || k === "city-bengaluru") ? k : "city";
}

/** Example counts for the drawing only: [shops like yours, minutes to the closest]. */
const EXAMPLE: Record<string, [number, number]> = {
  "kirana-grocery": [24, 1], "stationery-books": [7, 5], "salon-personal-care": [14, 2], "gym-fitness": [5, 6],
  "coaching-tuition": [10, 4], "cafe-restaurant": [18, 3], pharmacy: [11, 3], "clothing-footwear": [20, 2], "clinic-diagnostic": [9, 4],
};

const BUSINESS_OPTIONS: PickOption[] = Object.entries(TERMS).map(([slug, t]) => ({
  value: slug, label: t.label, hint: HINT[slug]?.hint,
  art: <IconBadge d={t.icon} tone={HINT[slug]?.tone ?? "sage"} size="sm" />,
}));

const FIELD = "w-full rounded-2xl border border-line bg-cream/60 py-3 pl-11 pr-4 text-base text-ink placeholder:text-ink-faint transition hover:border-sage";

/** The first screen: one sentence to fill in, and a sketch of what you'll get. */
export function Landing({ cities, failed = false, initialBusiness = null, initialCity = null }: {
  cities: City[] | null; failed?: boolean; initialBusiness?: string | null; initialCity?: string | null;
}) {
  const router = useRouter();
  const [business, setBusiness] = useState(initialBusiness && TERMS[initialBusiness] ? initialBusiness : null);
  const [city, setCity] = useState(initialCity);
  const chosenCity = cities?.find((c) => c.slug === city) ?? null;
  const t = business ? term(business) : null;

  const go = (slug: string, point: Point | null) => {
    if (business) router.push(`/explore?${viewQuery({ city: slug, category: business, radius: 1000, point })}`);
  };
  const cityOptions: PickOption[] = (cities ?? []).map((c) => ({
    value: c.slug, label: c.name, hint: c.state,
    art: <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-cream text-ink"><Icon name={cityIcon(c.slug)} className="h-5 w-5" /></span>,
  }));

  return (
    <>
    <section aria-labelledby="hero-title" className="relative mx-auto max-w-6xl px-5">
      <div className="grid items-end gap-8 lg:grid-cols-[minmax(0,1fr)_470px] lg:gap-14">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-sage-wash px-3 py-1 text-xs font-semibold text-sage-deep">
            <span className="h-1.5 w-1.5 rounded-full bg-sage-deep" />Free · open data · no sign-up
          </p>
          <h1 id="hero-title" className="mt-4 font-hand text-6xl font-semibold leading-[0.92] text-balance sm:text-7xl lg:text-8xl">
            Thinking of opening a shop?
          </h1>
          <p className="mt-5 max-w-md text-lg text-ink-soft">
            Tell us what you have in mind. We&apos;ll show you the shops already there and the people who live around it, before you spend a rupee.
          </p>
        </div>

        <form id="start" onSubmit={(e) => { e.preventDefault(); if (chosenCity) go(chosenCity.slug, null); }}
          className="rounded-[2rem] border border-line bg-card p-5 shadow-[0_18px_50px_rgb(61_58_53/0.08)] sm:p-6">
          <p className="text-xl leading-[2.6] text-ink sm:text-[22px]">
            I want to open a{" "}
            <Picker label="Business" placeholder="choose a business" options={BUSINESS_OPTIONS} value={business}
              shown={t?.one} onChange={setBusiness} />{" "}
            in{" "}
            <Picker label="City" placeholder="pick a city" options={cityOptions} value={chosenCity?.slug ?? null}
              loading={!cities && !failed} onChange={setCity} />
          </p>
          {failed && <p role="alert" className="mt-2 rounded-2xl bg-clay-wash px-4 py-2 text-sm text-rose-deep">We couldn&apos;t load the cities. Check your connection and reload the page.</p>}

          <div className="mt-4 border-t border-line pt-5">
            <p className="mb-2 text-sm font-semibold text-ink-soft">
              Have a spot in mind? <span className="font-normal text-ink-faint">Optional</span>
            </p>
            <div className="relative">
              <Icon name="search" className="pointer-events-none absolute left-4 top-3.5 z-10 h-5 w-5 text-ink-faint" />
              {t && chosenCity ? (
                <PlaceSearch city={chosenCity.slug} placeholder={`A neighbourhood or landmark in ${chosenCity.name}`}
                  onPick={(h) => go(chosenCity.slug, h)} inputClassName={FIELD} />
              ) : (
                <input disabled aria-label="Search a place (choose a business and city first)" className={`${FIELD} cursor-not-allowed opacity-70 hover:border-line`}
                  placeholder="Choose a business and city first" />
              )}
            </div>
            {t && cities && (
              <LocateButton cities={cities} onFound={(p, slug) => go(slug, p)}
                className="mt-2 text-sm font-semibold text-sage-deep underline underline-offset-4 disabled:opacity-50" />
            )}
          </div>

          <button type="submit" disabled={!t || !chosenCity}
            className="group mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-sage-deep px-5 font-bold text-card transition hover:bg-[#4f6957] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sage disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-soft">
            {t && chosenCity ? `Show me where to look in ${chosenCity.name}` : "Show me where to look"}
            <Icon name="arrow" className="h-4 w-4 transition group-enabled:group-hover:translate-x-1" />
          </button>
          <p className="mt-2 text-center text-xs text-ink-faint">No spot yet? We&apos;ll suggest areas with plenty of people and fewer shops like yours.</p>
        </form>
      </div>

      <HeroMap business={business} />
    </section>
    <LandingMore cities={cities} onCity={setCity} cityIcon={cityIcon} />
    </>
  );
}

// ---- The sketch under the hero ---------------------------------------------------------------

/** Same drawing every time, on server and browser alike. */
function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const r1 = seeded(7);
const BLOCKS: [number, number, number, number][] = [];
for (let y = -10; y < 430; y += 78) for (let x = -20; x < 1220; x += 104) {
  if (r1() < 0.12) continue;
  BLOCKS.push([x + r1() * 10, y + r1() * 10, 70 + r1() * 24, 50 + r1() * 20].map((v) => Math.round(v)) as [number, number, number, number]);
}
const PIN = [600, 215] as const;
const PEOPLE = Array.from({ length: 170 }, () => {
  const a = r1() * 6.283, d = 40 + r1() * r1() * 430;
  return [Math.round(PIN[0] + Math.cos(a) * d * 1.6), Math.round(PIN[1] + Math.sin(a) * d * 0.8), +(2 + r1() * 1.6).toFixed(1)];
});
const SHOPS = Array.from({ length: 30 }, (_, i) => {
  const a = r1() * 6.283, d = (i < 3 ? 60 : 80) + r1() * 220;
  return [Math.round(PIN[0] + Math.cos(a) * d), Math.round(PIN[1] + Math.sin(a) * d * 0.62)];
});

function HeroMap({ business }: { business: string | null }) {
  const slug = business ?? "cafe-restaurant";
  const t = term(slug);
  const [shops, walk] = EXAMPLE[slug] ?? [12, 3];
  const note = business ? `your ${t.one}?` : "your shop?";
  return (
    <figure className="mt-10 sm:mt-12" aria-label="Example of what you will see">
      <div className="relative h-72 overflow-hidden rounded-[2rem] border border-line bg-[#f3efe6] sm:h-[22rem] lg:h-[26rem]">
        <svg viewBox="0 0 1200 430" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
          <g fill="#ebe5d8">{BLOCKS.map(([x, y, w, h], i) => <rect key={i} x={x} y={y} width={w} height={h} rx="10" />)}</g>
          <ellipse cx="180" cy="200" rx="64" ry="40" fill="#dbe6d8" />
          <ellipse cx="1040" cy="340" rx="80" ry="44" fill="#dbe6d8" />
          <path d="M700 350 q60 -30 130 0 q-60 40 -130 0z" fill="#cfdfe3" />
          <g fill="none" stroke="#fffdf9" strokeLinecap="round">
            <path d="M-20 270 C 200 248, 380 298, 600 270 S 960 208, 1220 244" strokeWidth="18" />
            <path d="M560 -20 C 580 100, 540 188, 600 270 S 660 388, 640 450" strokeWidth="13" />
            <path d="M-20 120 C 300 138, 760 102, 1220 132" strokeWidth="9" />
            <path d="M300 -20 C 280 140, 330 300, 290 450" strokeWidth="8" />
            <path d="M900 -20 C 880 160, 930 300, 890 450" strokeWidth="8" />
          </g>
          <g fill="#7f9b86" opacity="0.42">{PEOPLE.map(([x, y, rr], i) => <circle key={i} cx={x} cy={y} r={rr} />)}</g>
          <g className="scout-ring">
            <ellipse cx={PIN[0]} cy={PIN[1]} rx="300" ry="186" fill="#7f9b86" fillOpacity="0.09" stroke="#5e7a66" strokeWidth="2" strokeDasharray="6 6" />
            <ellipse cx={PIN[0]} cy={PIN[1]} rx="150" ry="93" fill="none" stroke="#5e7a66" strokeOpacity="0.4" strokeDasharray="2 7" />
          </g>
          <text x={PIN[0]} y={PIN[1] - 194} textAnchor="middle" fontSize="15" fontWeight="800" fill="#5e7a66"
            paintOrder="stroke" stroke="#f3efe6" strokeWidth="5">1 km · about 12 min walk</text>
          <g key={slug}>
            {SHOPS.slice(0, shops).map(([x, y], i) => (
              <circle key={i} className="scout-pop" style={{ animationDelay: `${0.15 + i * 0.035}s` }}
                cx={x} cy={y} r="8" fill="#c7705f" stroke="#fffdf9" strokeWidth="2.5" />
            ))}
          </g>
          <ellipse cx={PIN[0]} cy={PIN[1] + 4} rx="12" ry="4" fill="#3d3a35" opacity="0.18" />
          <path d={`M${PIN[0]} ${PIN[1]}s-20-18-20-34a20 20 0 0140 0c0 16-20 34-20 34z`} fill="#5e7a66" stroke="#fffdf9" strokeWidth="3" />
          <circle cx={PIN[0]} cy={PIN[1] - 34} r="7" fill="#fffdf9" />
          {/* a handwritten note by the pin, in the visitor's own words */}
          <path d="M688 150 C 668 152, 650 162, 636 180" fill="none" stroke="#3d3a35" strokeWidth="2" strokeLinecap="round" />
          <path d="M634 168 L 635 182 L 648 177" fill="none" stroke="#3d3a35" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <text x="694" y="152" fontSize="34" fontWeight="600" fill="#3d3a35" style={{ fontFamily: "var(--font-hand)" }}
            paintOrder="stroke" stroke="#f3efe6" strokeWidth="6">{note}</text>
        </svg>

        <Tag className="left-4 top-4 sm:left-6 sm:top-6" icon={<IconBadge d={t.icon} tone="clay" size="sm" />} value={String(shops)} text={`${t.many} nearby`} />
        <Tag className="right-6 top-[38%] hidden sm:flex" icon={<IconBadge name="people" tone="sage" size="sm" />} value="48,000" text="people live within 1 km" />
        <Tag className="bottom-4 left-4 sm:bottom-6 sm:left-6" icon={<IconBadge name="walk" tone="ink" size="sm" />} value={`${walk} min`} text="walk to the closest one" />
      </div>
      <figcaption className="mt-3 text-center text-xs text-ink-faint">An example. Your numbers come from open map and population data.</figcaption>
    </figure>
  );
}

function Tag({ className, icon, value, text }: { className: string; icon: ReactNode; value: string; text: string }) {
  return (
    <div className={`absolute flex items-center gap-2 rounded-2xl bg-card/95 px-3 py-2 shadow-[0_4px_14px_rgb(61_58_53/0.08)] ${className}`}>
      {icon}
      <span className="text-xs leading-tight text-ink-soft"><b className="block font-hand text-2xl leading-none text-ink">{value}</b>{text}</span>
    </div>
  );
}
