import type { Metadata } from "next";
import { Suspense } from "react";
import { lat, lng, radius, slug } from "@/lib/validation";
import Explorer from "./explorer";
import { DEFAULT_VIEW, type View } from "./shared";

export const metadata: Metadata = { title: "Explore · LocalScout" };

// Shared links carry the whole view: /explore?city=pune&category=pharmacy&radius=1000&lat=…&lng=…
// Anything missing or malformed falls back to the default.
export default function ExplorePage({ searchParams }: PageProps<"/explore">) {
  return (
    <Suspense fallback={<p className="p-5 font-hand text-4xl font-semibold leading-none">LocalScout</p>}>
      <LinkedExplorer searchParams={searchParams} />
    </Suspense>
  );
}

async function LinkedExplorer({ searchParams }: Pick<PageProps<"/explore">, "searchParams">) {
  const q = await searchParams;
  const pLat = q.lat ? lat.safeParse(q.lat) : null;
  const pLng = q.lng ? lng.safeParse(q.lng) : null;
  const initial: View = {
    city: slug.safeParse(q.city).data ?? DEFAULT_VIEW.city,
    category: slug.safeParse(q.category).data ?? DEFAULT_VIEW.category,
    radius: radius.safeParse(q.radius).data ?? DEFAULT_VIEW.radius,
    point: pLat?.success && pLng?.success ? { lat: pLat.data, lng: pLng.data } : null,
  };
  return <Explorer initial={initial} />;
}
