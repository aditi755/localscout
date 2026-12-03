// Everyday words for each business type, used wherever the app talks to a shop owner.
// Wording only: which places count as what is configured in the database.

export type Term = {
  /** Shown on the start screen and in the business menu. */
  label: string;
  /** "Opening a ___" / "1 ___" */
  one: string;
  /** "24 ___" */
  many: string;
  /** What to ask the municipal office about. Examples, not legal advice. */
  licence: string;
  /** 24×24 line icon. */
  icon: string;
};

export const TERMS: Record<string, Term> = {
  "kirana-grocery": {
    label: "Grocery / kirana", one: "grocery store", many: "grocery stores",
    licence: "FSSAI food registration and shop registration",
    icon: "M4 9h16l-1.5 10h-13zM8 9l3-5M16 9l-3-5",
  },
  "stationery-books": {
    label: "Stationery & books", one: "stationery shop", many: "stationery & book shops",
    licence: "shop registration",
    icon: "M5 4h9a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h9",
  },
  "salon-personal-care": {
    label: "Salon / barber", one: "salon", many: "salons",
    licence: "shop registration and a local trade licence",
    icon: "M3.5 7a2.5 2.5 0 105 0a2.5 2.5 0 10-5 0M3.5 17a2.5 2.5 0 105 0a2.5 2.5 0 10-5 0M8 8.5L20 17M8 15.5L20 7",
  },
  "gym-fitness": {
    label: "Gym", one: "gym", many: "gyms",
    licence: "shop registration and a local trade licence",
    icon: "M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12",
  },
  "coaching-tuition": {
    label: "Coaching / tuition", one: "coaching centre", many: "coaching centres",
    licence: "shop registration and, in some states, coaching centre registration",
    icon: "M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5",
  },
  "cafe-restaurant": {
    label: "Café / restaurant", one: "café or restaurant", many: "cafés & restaurants",
    licence: "an FSSAI food licence and a local trade licence",
    icon: "M4 9h12v5a5 5 0 01-5 5H9a5 5 0 01-5-5zM16 10h2a2.5 2.5 0 010 5h-2M8 3v3M12 3v3",
  },
  pharmacy: {
    label: "Pharmacy", one: "pharmacy", many: "pharmacies",
    licence: "a retail drug licence and a registered pharmacist",
    icon: "M9 3h6v6h6v6h-6v6H9v-6H3V9h6z",
  },
  "clothing-footwear": {
    label: "Clothes & shoes", one: "clothing shop", many: "clothing & shoe shops",
    licence: "shop registration and GST registration",
    icon: "M8 4L2 8l2 4 3-1v9h10v-9l3 1 2-4-6-4a4 4 0 01-8 0z",
  },
  "clinic-diagnostic": {
    label: "Clinic / lab", one: "clinic", many: "clinics & labs",
    licence: "clinic registration (the rules differ by state)",
    icon: "M3 12h4l2-6 4 12 2-6h6",
  },
};

/** Falls back to the database name for a category added later. */
export function term(slug: string, name?: string): Term {
  const n = name ?? slug.replace(/-/g, " ");
  return TERMS[slug] ?? { label: n, one: "business like yours", many: "businesses like yours", licence: "shop registration", icon: "M4 10h16v10H4zM3 10l2-6h14l2 6" };
}

/** Places that stand in for a group of people, by audience_groups.slug. */
export const AUDIENCE_PLACES: Record<string, string> = {
  students: "schools, colleges and hostels",
  workers: "offices",
  visitors: "hospitals, malls and places to go out",
};

export function joinWords(items: string[]) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/** Straight-line distance at an easy walking pace (about 80 m a minute). */
export const walkMinutes = (metres: number) => Math.max(1, Math.round(metres / 80));
