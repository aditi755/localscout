// Pure normalization helpers for imported place data.

const LEGAL_SUFFIXES = /\b(pvt\.?|private|ltd\.?|limited|llp|inc\.?|co\.?|company|& co)\b/g;

export function cleanText(s: string | null | undefined): string | null {
  if (!s) return null;
  const t = s.replace(/\\n|\r|\n|\t/g, " ").replace(/\s+/g, " ").trim();
  return t.length ? t : null;
}

/** Lowercase, strip punctuation and legal suffixes; used for dedup and search. */
export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[|,–—\-_/\\()[\]{}.'"`!@#$%^*+=:;?<>~]/g, " ")
    .replace(LEGAL_SUFFIXES, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Indian phone numbers -> E.164 (+91XXXXXXXXXX) where recognisable, else null. */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let d = raw.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  if (d.startsWith("0091")) d = d.slice(4);
  else if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  if (d.length !== 10) return null;
  return `+91${d}`;
}

export function normalizeWebsite(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let s = raw.trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    u.hostname = u.hostname.toLowerCase();
    return u.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

/** Approximate distance in metres (equirectangular; accurate enough at <1 km). */
export function metresBetween(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const x = ((lng2 - lng1) * Math.PI) / 180 * Math.cos((((lat1 + lat2) / 2) * Math.PI) / 180);
  const y = ((lat2 - lat1) * Math.PI) / 180;
  return Math.sqrt(x * x + y * y) * R;
}
