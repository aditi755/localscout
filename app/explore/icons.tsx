// Hand-drawn style line icons (24×24, round caps), matching the category icons in lib/plain.ts.

export const ICONS = {
  store: "M4 10h16v10H4zM3 10l2-6h14l2 6M9 20v-5h6v5",
  people: "M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 11a2.6 2.6 0 100-5.2M17.5 14.2c2 .7 3.5 2.8 3.5 5.8",
  home: "M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5",
  balance: "M12 4v16M5 20h14M6 8h12M6 8l-3 6c0 1.7 1.3 2.5 3 2.5S9 15.7 9 14zM18 8l-3 6c0 1.7 1.3 2.5 3 2.5s3-.8 3-2.5z",
  sparkle: "M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7zM19 16c.3 1.6 1 2.4 2.5 2.7-1.5.3-2.2 1-2.5 2.6-.3-1.6-1-2.3-2.5-2.6 1.5-.3 2.2-1.1 2.5-2.7z",
  buildings: "M3 21h18M5 21V9l5-3v15M10 21V4l9 4v13M13 9h3M13 12h3M13 15h3M7 12h1M7 15h1",
  school: "M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5M22 9v5",
  office: "M5 21V5a1 1 0 011-1h12a1 1 0 011 1v16M3 21h18M9 8h2M13 8h2M9 12h2M13 12h2M10 21v-4h4v4",
  visitors: "M4 20V9l8-5 8 5v11M9 20v-6h6v6M8 11h.01M16 11h.01",
  walk: "M13 4.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM10 21l2-6 3 3v3M8 12l2-4 4 1 2 3 2 1M10 8l-1 5",
  check: "M5 12.5l4.5 4.5L19 7",
  list: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  overview: "M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z",
  shield: "M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6zM8.5 12l2.5 2.5 4.5-5",
  info: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5M12 8h.01",
  heat: "M12 3c3 4 6 6.5 6 10.5a6 6 0 01-12 0C6 10 8 8 9 5.5c1 2 2 3 3 3.5.3-2 .2-4 0-6z",
  rings: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8zM12 12h.01",
  pin: "M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0113 0c0 5.4-6.5 11-6.5 11zM12 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z",
  compass: "M12 21a9 9 0 100-18 9 9 0 000 18zM15.5 8.5l-2 5-5 2 2-5z",
  search: "M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM20 20l-4.8-4.8",
  arrow: "M5 12h14M13 6l6 6-6 6",
  back: "M19 12H5M11 6l-6 6 6 6",
  // Hand-drawn city landmarks
  "city-delhi-ncr": "M3 21h18M5 21V9h14v12M9.5 21v-6.5a2.5 2.5 0 015 0V21M4 9h16M7 9V6.5h10V9M10 6.5V4.5h4v2",
  "city-pune": "M3 21h18M4.5 21V9.5l2.5-2 2.5 2V21M14.5 21V9.5l2.5-2 2.5 2V21M9.5 21v-5.5a2.5 2.5 0 015 0V21M9.5 12.5h5M7 7.5V5M17 7.5V5",
  "city-bengaluru": "M3 21h18M5.5 21v-7.5h13V21M4.5 13.5h15M7.5 13.5a4.5 4.5 0 019 0M12 9V6.5M11 6.5h2M9 21v-4M12 21v-4M15 21v-4",
  city: "M3 21h18M5 21V8l6-3v16M11 21V11h8v10M14 14h2M14 17h2M7.5 11h1M7.5 14h1M7.5 17h1",
} as const;

export type IconName = keyof typeof ICONS;

/** A line icon. Pass `name` for the set above, or `d` for any path (e.g. a category icon). */
export function Icon({ name, d, className = "h-5 w-5" }: { name?: IconName; d?: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d ?? (name ? ICONS[name] : "")} />
    </svg>
  );
}

/** Icon in a soft round badge. */
export function IconBadge({ name, d, tone = "sage", size = "md" }: { name?: IconName; d?: string; tone?: Tone; size?: "sm" | "md" | "lg" }) {
  const box = { sm: "h-8 w-8", md: "h-10 w-10", lg: "h-14 w-14" }[size];
  const icon = { sm: "h-4 w-4", md: "h-5 w-5", lg: "h-7 w-7" }[size];
  return <span className={`grid shrink-0 place-items-center rounded-2xl ${box} ${TONE[tone]}`}><Icon name={name} d={d} className={icon} /></span>;
}

export type Tone = "sage" | "clay" | "honey" | "sky" | "ink";
export const TONE: Record<Tone, string> = {
  sage: "bg-sage-wash text-sage-deep",
  clay: "bg-clay-wash text-rose-deep",
  honey: "bg-honey-wash text-honey-deep",
  sky: "bg-sky-wash text-sky-deep",
  ink: "bg-cream text-ink",
};
