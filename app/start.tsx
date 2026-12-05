"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { TERMS, term } from "@/lib/plain";
import { Icon, IconBadge, type IconName, type Tone } from "./explore/icons";
import { viewQuery, type City } from "./explore/shared";
import { LocateButton, PlaceSearch } from "./place-search";

/** One line under each business type on the first screen. */
const HINT: Record<string, { hint: string; tone: Tone }> = {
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
const CARD = "rounded-3xl border border-line bg-card transition duration-200 hover:-translate-y-0.5 hover:border-sage hover:shadow-[0_10px_30px_rgb(61_58_53/0.08)] focus-visible:outline-2 focus-visible:outline-sage motion-reduce:hover:translate-y-0";

/** Three questions, one per screen. Answers live in the URL so the phone's Back button works. */
export default function Start() {
  const params = useSearchParams();
  const business = params.get("business");
  const city = params.get("city");
  const [cities, setCities] = useState<City[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch("/api/cities").then((r) => (r.ok ? r.json() : Promise.reject())).then((c) => setCities(c.cities ?? [])).catch(() => setFailed(true));
  }, []);

  if (!business || !TERMS[business]) return <ChooseBusiness />;
  if (failed) return <p role="alert" className="rounded-2xl bg-clay-wash px-4 py-3 text-rose-deep">We couldn&apos;t load the cities. Check your connection and reload the page.</p>;
  const chosen = cities?.find((c) => c.slug === city);
  if (!city || (cities && !chosen)) return <ChooseCity business={business} cities={cities} />;
  return <ChoosePlace business={business} city={city} cityName={chosen?.name ?? "the city"} cities={cities ?? []} />;
}

export function ChooseBusiness() {
  return (
    <>
      <p className="inline-flex items-center gap-2 rounded-full bg-sage-wash px-3 py-1 text-xs font-semibold text-sage-deep">
        <span className="h-1.5 w-1.5 rounded-full bg-sage-deep" />Free · open data · no sign-up
      </p>
      <h1 className="mt-4 font-hand text-5xl font-semibold leading-[0.95] text-balance sm:text-7xl">Thinking of opening a shop?</h1>
      <p className="mt-4 max-w-lg text-lg text-ink-soft">See which shops are already there and who lives nearby, before you spend any money.</p>

      <Steps at={1} />
      <h2 className="mb-3 text-lg font-semibold">What do you want to open?</h2>
      <ul className="grid grid-cols-3 gap-2 sm:gap-3">
        {Object.entries(TERMS).map(([slug, t]) => (
          <li key={slug}>
            <Link href={`/?business=${slug}`} scroll={false} className={`${CARD} flex h-full flex-col items-center gap-2 px-2 py-4 text-center sm:items-start sm:p-4 sm:text-left`}>
              <IconBadge d={t.icon} tone={HINT[slug]?.tone ?? "sage"} />
              <span className="text-sm font-semibold leading-tight">{t.label}</span>
              <span className="hidden text-xs text-ink-soft sm:block">{HINT[slug]?.hint}</span>
            </Link>
          </li>
        ))}
      </ul>

      <ol className="mt-10 grid gap-4 border-t border-line pt-6 text-sm sm:grid-cols-3">
        {([["store", "Pick your shop and city"], ["pin", "Drop a pin, or let us suggest areas"], ["check", "See shops, people and what to check next"]] as [IconName, string][]).map(([icon, text], i) => (
          <li key={text} className="flex items-start gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-card text-ink-soft"><Icon name={icon} className="h-4 w-4" /></span>
            <span><b className="block text-xs text-ink-faint">Step {i + 1}</b>{text}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

function ChooseCity({ business, cities }: { business: string; cities: City[] | null }) {
  const t = term(business);
  return (
    <>
      <Steps at={2} business={business} />
      <h1 className="font-hand text-5xl font-semibold leading-none sm:text-6xl">Which city?</h1>
      <p className="mt-3 text-ink-soft">For your {t.one}. We cover these cities so far, with more to come.</p>
      <ul className="mt-7 grid gap-3 sm:grid-cols-3">
        {cities?.map((c) => (
          <li key={c.slug}>
            <Link href={`/?business=${business}&city=${c.slug}`} className={`${CARD} group flex h-full items-center gap-4 p-4 sm:flex-col sm:items-start sm:p-5`}>
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-cream text-ink transition group-hover:bg-sage-wash group-hover:text-sage-deep">
                <Icon name={cityIcon(c.slug)} className="h-8 w-8" />
              </span>
              <span className="flex-1">
                <span className="block text-lg font-semibold leading-tight">{c.name}</span>
                <span className="text-sm text-ink-soft">{c.state}</span>
              </span>
              <Icon name="arrow" className="h-5 w-5 text-ink-faint transition group-hover:translate-x-0.5 group-hover:text-sage-deep sm:hidden" />
            </Link>
          </li>
        )) ?? [0, 1, 2].map((i) => <li key={i} className="h-24 animate-pulse rounded-3xl bg-cream sm:h-40" />)}
      </ul>
    </>
  );
}

function ChoosePlace({ business, city, cityName, cities }: { business: string; city: string; cityName: string; cities: City[] }) {
  const router = useRouter();
  const t = term(business);
  const go = (slug: string, point: { lat: number; lng: number }) => router.push(`/explore?${viewQuery({ city: slug, category: business, radius: 1000, point })}`);
  return (
    <>
      <Steps at={3} business={business} city={city} cityName={cityName} />
      <h1 className="font-hand text-5xl font-semibold leading-none sm:text-6xl">Do you have a place in mind?</h1>
      <div className="mt-7 grid gap-3 sm:grid-cols-2">
        <div className="rounded-3xl border border-line bg-card p-5">
          <IconBadge name="pin" tone="clay" />
          <h2 className="mb-1 mt-3 text-lg font-semibold">Yes, I know the area</h2>
          <p className="mb-3 text-sm text-ink-soft">Search a neighbourhood or landmark, and we&apos;ll show what&apos;s around it.</p>
          <PlaceSearch city={city} placeholder={`Search in ${cityName}`} onPick={(h) => go(city, h)} />
          <LocateButton cities={cities} onFound={(p, slug) => go(slug, p)} className="mt-3 text-sm font-semibold text-sage-deep underline underline-offset-4" />
        </div>
        <Link href={`/explore?${viewQuery({ city, category: business, radius: 1000, point: null })}`}
          className="group flex flex-col rounded-3xl bg-sage-deep p-5 text-card transition hover:-translate-y-0.5 hover:shadow-[0_10px_30px_rgb(61_58_53/0.15)] motion-reduce:hover:translate-y-0">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-card/15"><Icon name="compass" /></span>
          <span className="mt-3 block text-lg font-semibold">No, show me where to look</span>
          <span className="mt-1 block text-sm text-card/85">A map of {cityName} with areas worth a visit for a {t.one}: plenty of people, fewer shops like yours.</span>
          <span className="mt-auto flex items-center gap-1.5 pt-5 text-sm font-semibold">Open the map <Icon name="arrow" className="h-4 w-4 transition group-hover:translate-x-1" /></span>
        </Link>
      </div>
    </>
  );
}

/** Progress, with the answers so far as chips that go back to that question. */
function Steps({ at, business, city, cityName }: { at: 1 | 2 | 3; business?: string; city?: string; cityName?: string }) {
  const t = business ? term(business) : null;
  const items = [
    { n: 1, label: "Business", done: t?.label, href: "/" },
    { n: 2, label: "City", done: city ? cityName : undefined, href: `/?business=${business}` },
    { n: 3, label: "Place", done: undefined, href: "" },
  ];
  return (
    <nav aria-label="Progress" className={at === 1 ? "mb-4 mt-9" : "mb-7"}>
      <ol className="flex flex-wrap items-center gap-1.5 text-sm">
        {items.map((s, i) => (
          <li key={s.n} className="flex items-center gap-1.5">
            {s.done && s.n < at ? (
              <Link href={s.href} title={`Change ${s.label.toLowerCase()}`} className="flex items-center gap-1.5 rounded-full border border-line bg-card py-1 pl-1 pr-3 font-semibold transition hover:border-sage hover:bg-sage-wash">
                <span className="grid h-5 w-5 place-items-center rounded-full bg-sage-deep text-card"><Icon name="check" className="h-3 w-3" /></span>
                {s.n === 1 && t ? <Icon d={t.icon} className="h-4 w-4 text-ink-soft" /> : null}{s.done}
              </Link>
            ) : (
              <span aria-current={s.n === at ? "step" : undefined}
                className={`flex items-center gap-1.5 rounded-full py-1 pl-1 pr-3 ${s.n === at ? "bg-ink font-semibold text-card" : "text-ink-faint"}`}>
                <span className={`grid h-5 w-5 place-items-center rounded-full text-[11px] font-bold ${s.n === at ? "bg-card text-ink" : "border border-line"}`}>{s.n}</span>
                {s.label}
              </span>
            )}
            {i < items.length - 1 && <span className="h-px w-4 bg-line" aria-hidden />}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function cityIcon(slug: string): IconName {
  const k = `city-${slug}`;
  return (k === "city-delhi-ncr" || k === "city-pune" || k === "city-bengaluru") ? k : "city";
}

// ---- The example card on the right (wide screens) -------------------------------------------

/** What the result looks like, drawn by hand. Example numbers, labelled as such. */
export function Preview() {
  const params = useSearchParams();
  return <PreviewCard business={params.get("business")} />;
}

export function PreviewCard({ business }: { business: string | null }) {
  const t = term(business && TERMS[business] ? business : "cafe-restaurant");
  return (
    <figure className="relative" aria-label="Example of what you will see">
      <div className="relative overflow-hidden rounded-[2rem] border border-line bg-card p-3 shadow-[0_20px_60px_rgb(61_58_53/0.10)]">
        <svg viewBox="0 0 400 420" className="block w-full rounded-[1.5rem] bg-[#f3efe6]" aria-hidden>
          {/* blocks and streets */}
          <g fill="#ebe5d8">
            <rect x="20" y="24" width="110" height="80" rx="10" /><rect x="150" y="18" width="90" height="60" rx="10" /><rect x="262" y="30" width="118" height="90" rx="10" />
            <rect x="14" y="128" width="80" height="120" rx="10" /><rect x="300" y="146" width="86" height="110" rx="10" />
            <rect x="24" y="280" width="120" height="110" rx="10" /><rect x="170" y="318" width="100" height="84" rx="10" /><rect x="290" y="282" width="96" height="120" rx="10" />
          </g>
          <path d="M-10 262 C 90 240, 170 270, 240 250 S 360 210, 420 232" stroke="#fffdf9" strokeWidth="16" fill="none" strokeLinecap="round" />
          <path d="M150 -10 C 160 90, 120 170, 168 250 S 210 380, 196 440" stroke="#fffdf9" strokeWidth="12" fill="none" strokeLinecap="round" />
          <path d="M-10 118 C 120 130, 260 110, 420 136" stroke="#fffdf9" strokeWidth="8" fill="none" strokeLinecap="round" />
          <path d="M318 -10 C 300 120, 340 300, 300 440" stroke="#fffdf9" strokeWidth="8" fill="none" strokeLinecap="round" />
          <ellipse cx="82" cy="190" rx="34" ry="22" fill="#cfdfe3" />
          {/* heat + circle */}
          <circle cx="270" cy="300" r="46" fill="#c98a74" opacity="0.16" /><circle cx="262" cy="296" r="24" fill="#c98a74" opacity="0.18" />
          <circle cx="200" cy="210" r="150" fill="#7f9b86" fillOpacity="0.08" stroke="#5e7a66" strokeWidth="1.6" strokeDasharray="5 5" />
          <circle cx="200" cy="210" r="75" fill="none" stroke="#5e7a66" strokeOpacity="0.35" strokeDasharray="2 6" />
          <text x="200" y="128" textAnchor="middle" fontSize="11" fontWeight="700" fill="#5e7a66">500 m · 6 min</text>
          {/* shops */}
          {[[120, 160], [252, 128], [288, 300], [262, 318], [246, 286], [130, 300], [320, 220], [96, 250], [210, 336]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="6.5" fill="#c7705f" stroke="#fffdf9" strokeWidth="2" />
          ))}
          {/* pin */}
          <path d="M200 214s-16-14-16-27a16 16 0 0132 0c0 13-16 27-16 27z" fill="#5e7a66" stroke="#fffdf9" strokeWidth="2.5" />
          <circle cx="200" cy="187" r="5.5" fill="#fffdf9" />
        </svg>

        {/* floating chips */}
        <div className="absolute left-6 top-6 flex items-center gap-2 rounded-2xl bg-card/95 px-3 py-2 shadow-sm">
          <IconBadge d={t.icon} tone="clay" size="sm" />
          <span className="text-xs leading-tight"><b className="block font-hand text-xl leading-none">9</b>{t.many} nearby</span>
        </div>
        <div className="absolute right-6 top-[38%] flex items-center gap-2 rounded-2xl bg-card/95 px-3 py-2 shadow-sm">
          <IconBadge name="people" tone="sage" size="sm" />
          <span className="text-xs leading-tight"><b className="block font-hand text-xl leading-none">60,000</b>people live here</span>
        </div>
        <div className="absolute bottom-6 left-6 flex items-center gap-2 rounded-2xl bg-card/95 px-3 py-2 shadow-sm">
          <IconBadge name="walk" tone="ink" size="sm" />
          <span className="text-xs leading-tight"><b className="block font-hand text-xl leading-none">4 min</b>to the closest one</span>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-ink-faint">An example. Your numbers come from open map and population data.</figcaption>
    </figure>
  );
}
