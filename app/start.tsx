"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { TERMS, term } from "@/lib/plain";
import { viewQuery, type City } from "./explore/shared";
import { LocateButton, PlaceSearch } from "./place-search";

const TILE = "rounded-2xl border border-line bg-card transition hover:border-sage hover:bg-sage-wash";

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
      <h1 className="font-hand text-5xl font-semibold leading-none text-balance sm:text-6xl">Thinking of opening a shop?</h1>
      <p className="mt-3 max-w-lg text-lg text-ink-soft">See which shops are already there and how many people live nearby, before you spend any money.</p>
      <h2 className="mb-3 mt-9 text-lg font-semibold">What do you want to open?</h2>
      <ul className="grid grid-cols-3 gap-2 sm:gap-3">
        {Object.entries(TERMS).map(([slug, t]) => (
          <li key={slug}>
            <Link href={`/?business=${slug}`} scroll={false} className={`${TILE} flex h-full flex-col items-center gap-2 px-2 py-4 text-center text-sm sm:py-5`}>
              <Icon d={t.icon} />
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function ChooseCity({ business, cities }: { business: string; cities: City[] | null }) {
  return (
    <>
      <Step n={2} back="/" />
      <h1 className="font-hand text-5xl font-semibold leading-none">Which city?</h1>
      <p className="mt-3 text-ink-soft">For your {term(business).one}. We cover these cities so far.</p>
      <ul className="mt-6 space-y-2">
        {cities?.map((c) => (
          <li key={c.slug}><Link href={`/?business=${business}&city=${c.slug}`} className={`${TILE} block px-5 py-4 text-lg`}>{c.name}</Link></li>
        )) ?? <li className="text-ink-faint">Loading cities…</li>}
      </ul>
    </>
  );
}

function ChoosePlace({ business, city, cityName, cities }: { business: string; city: string; cityName: string; cities: City[] }) {
  const router = useRouter();
  const go = (slug: string, point: { lat: number; lng: number }) => router.push(`/explore?${viewQuery({ city: slug, category: business, radius: 1000, point })}`);
  return (
    <>
      <Step n={3} back={`/?business=${business}`} />
      <h1 className="font-hand text-5xl font-semibold leading-none">Do you have a place in mind?</h1>
      <div className="mt-7 rounded-2xl border border-line bg-card p-5">
        <h2 className="mb-3 text-lg font-semibold">Yes, I know the area</h2>
        <PlaceSearch city={city} placeholder={`Search a neighbourhood in ${cityName}`} onPick={(h) => go(city, h)} />
        <LocateButton cities={cities} onFound={(p, slug) => go(slug, p)} className="mt-3 text-sm font-semibold text-sage-deep underline underline-offset-4" />
      </div>
      <Link href={`/explore?${viewQuery({ city, category: business, radius: 1000, point: null })}`}
        className="mt-3 block rounded-2xl bg-sage-deep p-5 text-card transition-opacity hover:opacity-90">
        <span className="block text-lg font-semibold">No, show me where to look</span>
        <span className="mt-1 block text-sm">A map of {cityName}, with areas worth a visit for a {term(business).one}.</span>
      </Link>
    </>
  );
}

function Step({ n, back }: { n: number; back: string }) {
  return (
    <p className="mb-6 flex items-center justify-between text-sm text-ink-soft">
      <Link href={back} className="underline underline-offset-4">Back</Link>
      <span>Question {n} of 3</span>
    </p>
  );
}

function Icon({ d }: { d: string }) {
  return <svg viewBox="0 0 24 24" className="h-7 w-7 text-sage-deep" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
}
