// Detect chains / brands across all imported cities.  Usage: npm run chains
// Two signals:
//   1. Overture brand tags (brand.names.primary / wikidata) — reliable but sparse (~4% of places).
//   2. Name frequency — the same normalized name prefix at many locations, in 2+ cities, within
//      the same kind of business (e.g. "apollo pharmacy", "dr lal pathlabs").
// Generic Indian shop names ("sai medical", "shree ganesh ...") are excluded with a stop-list.
// Results go to the editable `chains` table (set is_excluded = true to reject a false positive;
// that choice survives re-runs) and businesses.chain_key.
import { sql } from "./db/sql.ts";
import { normalizeName } from "./normalize.ts";

const MIN_LOCATIONS_MULTI_CITY = 8;   // name-frequency: in 2+ cities
const MIN_LOCATIONS_ONE_CITY = 20;    // name-frequency: regional chains in a single city
const MIN_BRAND_LOCATIONS = 3;        // Overture brand tag with wikidata
const MIN_BRAND_LOCATIONS_NO_WD = 5;  // Overture brand tag without wikidata

// First tokens that are common in independent shop names, not chain names.
const GENERIC_FIRST = new Set(`
  a al the new best top my our sai shri shree sri sree shiv shiva shivam om jai jay maa ma baba
  royal city star super modern national india indian bharat apna desi hotel dr doctor mr mrs
  krishna ganesh ganesha ganpati gajanan balaji laxmi lakshmi mahalaxmi durga hanuman bajrang ram
  shyam radhe radha siddhi siddhivinayak vinayak guru gurukrupa gurudev sadguru swami sant mahavir
  tirupati venkateshwara sairam ambika bhavani chamunda annapurna gayatri saraswati tulsi vishnu
  mahadev shubh mangal anand ashirwad swastik kamdhenu ganga yamuna kaveri sagar samarth jagdamba
  renuka vitthal morya khandoba shreeji shivshakti prime global perfect smart fresh green golden
  silver diamond crystal unique quality care life health family friends galaxy sun moon sky blue
  red classic elite premium metro urban sharma gupta singh kumar raj patel jain agarwal aggarwal
  bansal mittal goyal verma yadav khan shah desai kulkarni joshi deshpande rao reddy naidu iyer nair
  delhi pune bangalore bengaluru mumbai noida gurgaon gurugram ghaziabad faridabad
  medical medicals chemist chemists pharmacy general kirana grocery stores store beauty salon
  parlour parlor gym fitness clinic hospital dental tuition tuitions classes coaching academy
  institute cafe restaurant bakery bakers sweets dhaba boutique fashion collection garments
  math maths mathematics english science physics chemistry biology hindi computer tuition home
  department school college government govt municipal public primary private cut hair unisex
  ladies gents mens men women womens kids baby day play little`.split(/\s+/).filter(Boolean));
// "little" is generic, but these multi-token chains start with it; whitelisted by full prefix.
const PREFIX_WHITELIST = new Set(["little millennium", "little elly"]);

const rows = await sql<{ id: string; name: string; city_id: string; normalized_name: string; place_type: string; grp: string; brand_name: string | null; brand_wikidata: string | null }[]>`
  select b.id, b.name, b.city_id, b.normalized_name, b.place_type, pt."group" grp, b.brand_name, b.brand_wikidata
  from businesses b join place_types pt on pt.slug = b.place_type`;
console.log(`${rows.length.toLocaleString()} businesses`);

type Cand = { locations: number; cities: Set<string>; groups: Map<string, number>; names: Map<string, number>; wikidata: boolean };
const brandCands = new Map<string, Cand>();
const nameCands = new Map<string, Cand>();
const bump = (m: Map<string, Cand>, key: string, r: (typeof rows)[number], display: string) => {
  const c = m.get(key) ?? { locations: 0, cities: new Set(), groups: new Map(), names: new Map(), wikidata: false };
  c.locations++; c.cities.add(r.city_id);
  c.groups.set(r.grp, (c.groups.get(r.grp) ?? 0) + 1);
  c.names.set(display, (c.names.get(display) ?? 0) + 1);
  if (r.brand_wikidata) c.wikidata = true;
  m.set(key, c);
};

const prefix = (n: string) => {
  const t = n.split(" ").filter(Boolean);
  if (t.length < 2) return null;
  const p = `${t[0]} ${t[1]}`;
  if (PREFIX_WHITELIST.has(p)) return p;
  if (GENERIC_FIRST.has(t[0]) || t[0].length < 3) return null;
  return p;
};

for (const r of rows) {
  if (r.brand_name) bump(brandCands, normalizeName(r.brand_name), r, r.brand_name);
  const p = prefix(r.normalized_name);
  if (p) bump(nameCands, p, r, p);
}

const top = <T>(m: Map<T, number>) => [...m].sort((a, b) => b[1] - a[1])[0][0];
const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());
const chains = new Map<string, { display_name: string; place_group: string; locations: number; cities: number; source: string }>();

for (const [key, c] of brandCands) {
  const ok = c.wikidata ? c.locations >= MIN_BRAND_LOCATIONS : c.locations >= MIN_BRAND_LOCATIONS_NO_WD;
  if (ok && key.length >= 3) chains.set(key, { display_name: top(c.names), place_group: top(c.groups), locations: c.locations, cities: c.cities.size, source: "overture_brand" });
}
for (const [key, c] of nameCands) {
  if (chains.has(key)) continue;
  const ok = (c.cities.size >= 2 && c.locations >= MIN_LOCATIONS_MULTI_CITY) || c.locations >= MIN_LOCATIONS_ONE_CITY;
  // a real chain concentrates in one kind of business
  const groupShare = Math.max(...c.groups.values()) / c.locations;
  if (ok && groupShare >= 0.7) chains.set(key, { display_name: titleCase(key), place_group: top(c.groups), locations: c.locations, cities: c.cities.size, source: "name_frequency" });
}

// Merge variants of the same brand ("bata" / "bata shoe", "domino s" / "domino s pizza"):
// keys sharing a distinctive first word and the same kind of business map to the biggest one.
const alias = new Map<string, string>();
const byFirst = new Map<string, string[]>();
for (const k of chains.keys()) {
  const first = k.split(" ")[0];
  if (first.length < 4) continue;
  byFirst.set(first, [...(byFirst.get(first) ?? []), k]);
}
for (const keysForWord of byFirst.values()) {
  if (keysForWord.length < 2) continue;
  const byGroup = new Map<string, string[]>();
  for (const k of keysForWord) byGroup.set(chains.get(k)!.place_group, [...(byGroup.get(chains.get(k)!.place_group) ?? []), k]);
  for (const ks of byGroup.values()) {
    if (ks.length < 2) continue;
    // canonical: prefer an Overture brand, then the most locations
    const canon = [...ks].sort((a, b) =>
      Number(chains.get(b)!.source === "overture_brand") - Number(chains.get(a)!.source === "overture_brand") ||
      chains.get(b)!.locations - chains.get(a)!.locations)[0];
    for (const k of ks) {
      if (k === canon) continue;
      alias.set(k, canon);
      chains.get(canon)!.locations += chains.get(k)!.locations;
      chains.delete(k);
    }
  }
}
const resolve = (k: string | null) => (k ? alias.get(k) ?? (chains.has(k) ? k : null) : null);

const votesByKey = new Map<string, Map<string, number>>();
const brandVotes = new Map<string, Map<string, number>>();
function displayVotes(key: string, name: string) {
  const words = name
    .replace(/[|,([].*$/, "")      // drop "| branch", ", locality", "(...)"
    .replace(/\s+-\s+.*$/, "")     // drop " - Koregaon Park"
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join(" ")
    .replace(/[-:.,]+$/, "");
  if (!words) return;
  const v = votesByKey.get(key) ?? new Map<string, number>();
  v.set(words, (v.get(words) ?? 0) + 1);
  votesByKey.set(key, v);
}

// Assign chain_key per business: brand tag first, then name prefix.
const ids: string[] = [], keys: string[] = [];
for (const r of rows) {
  const k = resolve(r.brand_name ? normalizeName(r.brand_name) : null) ?? resolve(prefix(r.normalized_name));
  if (k) {
    ids.push(r.id); keys.push(k); displayVotes(k, r.name);
    if (r.brand_name) brandVotes.set(k, new Map([...(brandVotes.get(k) ?? []), [r.brand_name, (brandVotes.get(k)?.get(r.brand_name) ?? 0) + 1]]));
  }
}

// Display name: the most common real name prefix among a chain's locations
// (Overture brand labels are sometimes wrong or overly specific).
for (const [k, votes] of votesByKey) {
  const best = [...votes].sort((x, y) => y[1] - x[1])[0]?.[0];
  if (!best || !chains.has(k)) continue;
  // Prefer a short Overture brand name that extends the common prefix ("Cafe Coffee" -> "Cafe Coffee Day").
  const brand = [...(brandVotes.get(k) ?? [])].sort((x, y) => y[1] - x[1])[0]?.[0];
  const brandWords = brand?.trim().split(/\s+/) ?? [];
  const usable = brand && brandWords.length <= 3 && !/\b(ltd|limited|pvt|india|private)\b/i.test(brand)
    && normalizeName(brand).startsWith(normalizeName(best));
  chains.get(k)!.display_name = usable ? brand! : best;
}

await sql.begin(async (tx) => {
  const excluded = new Set((await tx`select chain_key from chains where is_excluded`).map((r) => r.chain_key));
  await tx`delete from chains where not is_excluded`;
  const chainRows = [...chains].filter(([k]) => !excluded.has(k)).map(([chain_key, v]) => ({ chain_key, ...v }));
  for (let i = 0; i < chainRows.length; i += 2000) await tx`insert into chains ${tx(chainRows.slice(i, i + 2000))}`;
  await tx`update businesses set chain_key = null where chain_key is not null`;
  for (let i = 0; i < ids.length; i += 5000) {
    await tx`update businesses b set chain_key = u.k
             from unnest(${ids.slice(i, i + 5000)}::uuid[], ${keys.slice(i, i + 5000)}::text[]) as u(id, k)
             where b.id = u.id`;
  }
});

const bySource = (s: string) => [...chains.values()].filter((c) => c.source === s).length;
console.log(`chains: ${chains.size} (overture_brand ${bySource("overture_brand")}, name_frequency ${bySource("name_frequency")}); businesses tagged: ${ids.length.toLocaleString()} (${((100 * ids.length) / rows.length).toFixed(1)}%)`);
console.log("top chains:", [...chains].sort((a, b) => b[1].locations - a[1].locations).slice(0, 60).map(([, v]) => `${v.display_name} [${v.place_group}] ${v.locations}`).join(" | "));
await sql.end();
