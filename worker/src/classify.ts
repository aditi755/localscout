// Category check: compares a business's source category with what its NAME says it is.
//
// Why: Overture's category is often wrong for Indian businesses ("Bhide's Science Classes" tagged
// fitness_trainer -> shown as a gym; "Balaji Trading and Plastics" tagged grocery_store). The name
// is usually the most honest signal an Indian shop has, in English, Marathi or Hindi.
//
// Decision, in order:
//   1. Hard rules (always wins), e.g. "dental lab" is a B2B lab, not a clinic.
//   2. Name strongly says the same family as the source        -> keep   (source+name, 0.95)
//   3. Name strongly says another type we know                  -> switch (name, 0.8)
//   4. Name weakly agrees with the source                       -> keep   (source+name, 0.85)
//   5. Name says it is a kind of business we don't cover        -> 'unclassified' (vetoed, 0.7)
//   6. Source category was vague and name weakly says a type   -> switch (name, 0.6)
//   7. Nothing in the name either way                           -> keep   (source, 0.7; 0.5 if vague)
// Pure function: no I/O, so it is unit-testable and used both at import and by `npm run reclassify`.

import { normalizeName } from "./normalize.ts";

type Signals = { strong: RegExp; weak?: RegExp; dev?: RegExp };
const w = (words: string) => new RegExp(`\\b(?:${words})\\b`);

/** Name signals per internal place type. Matched against normalizeName(name); `dev` against the raw name. */
export const SIGNALS: Record<string, Signals> = {
  hospital: { strong: w("hospital|hospitals|nursing home|maternity home"), dev: /रुग्णालय|हॉस्पिटल/ },
  college: {
    strong: w("college|colleges|mahavidyalaya|university|polytechnic|school of|school for|law school|business school|management school|nursing school|institute of (?:technology|management|engineering|hotel management|pharmacy|science|law|architecture|design)"),
    dev: /महाविद्यालय|विद्यापीठ/,
  },
  school: {
    strong: w("school|schools|vidyalaya|vidyalay|vidya mandir|vidya niketan|vidya bhavan|vidya bhawan|prashala|convent|kindergarten|preschool|pre school|playschool|play school|balwadi|shishu vihar|shikshan mandir|shishu mandir|bal mandir|balmandir|english medium|high school"),
    dev: /विद्यालय|शाळा|प्रशाला|विद्या मंदिर/,
  },
  library: {
    strong: w("library|libraries|abhyasika|reading room|study room|study centre|study center|vachanalaya|pustakalaya|granthalaya"),
    dev: /अभ्यासिका|वाचनालय|ग्रंथालय|पुस्तकालय/,
  },
  coaching_centre: {
    strong: w("classes|tuition|tuitions|coaching|tutorial|tutorials|tutor|tutors|cuemath|ielts|toefl|neet|jee|upsc|mpsc|spoken english|personality development|abacus|olympiad"),
    weak: w("academy|institute|training|learning|education|educational|courses|course"),
    dev: /क्लासेस|शिकवणी|अकॅडमी/,
  },
  diagnostic_centre: {
    strong: w("diagnostic|diagnostics|pathology|path lab|pathlab|pathlabs|imaging|x ray|xray|sonography|ultrasound|mri|ct scan|blood test|blood collection|thyrocare|metropolis"),
    weak: w("lab|labs|laboratory|scans|scan"),
  },
  clinic: {
    strong: w("clinic|clinics|polyclinic|dental|dentist|dentists|dentistry|orthodontic|orthodontics|physician|homoeopathy|homeopathy|homoeopathic|homeopathic|panchakarma|dermatology|dermatologist|ent|paediatrician|pediatrician|gynaecologist|gynecologist|orthopaedic|orthopedic|cardiologist|neurologist|chikitsalay|chikitsalaya|dawakhana|dispensary|health centre|health center|medical centre|medical center|oncology|oncologist|cancer|surgery|surgeon|laser|cardiac|heart|kidney|urology|diabetes|piles|ivf|fertility|hearing|speech therapy|psychologist|psychiatrist|psychiatry|ophthalmic|ophthalmology|eye hospital|eye institute"),
    weak: w("dr|doctor|doctors|ayurved|ayurveda|ayurvedic"),
    dev: /दवाखाना|क्लिनिक|चिकित्सालय/,
  },
  physiotherapy: { strong: w("physio|physiotherapy|physiotherapist|rehab|rehabilitation") },
  pharmacy: {
    // In India "Sai Medical" means a chemist's shop.
    strong: /\b(?:pharmacy|pharmacies|chemist|chemists|druggist|druggists|medicals|medico|medicos|medical (?:store|stores|hall|shop)|medical (?:and|&) general|medical$)\b/,
    weak: w("pharma|medical"),
    dev: /मेडिकल|औषध/,
  },
  gym: {
    strong: w("gym|gyms|gymnasium|fitness|crossfit|workout|health club|bodybuilding|body building|muscle|kettlebell|zumba|aerobics"),
    weak: w("fit|body|strength|athletic|sports club"),
    dev: /जिम|व्यायामशाळा/,
  },
  yoga_studio: { strong: w("yoga|yog"), dev: /योग/ },
  pilates_studio: { strong: w("pilates") },
  sports_centre: { strong: w("martial arts|karate|taekwondo|judo|kickboxing|boxing|badminton|swimming|cricket|football|basketball|volleyball|hockey|kabaddi|athletics|archery|tennis|skating|sports academy|sports complex") },
  spa: { strong: w("spa|massage") },
  salon: {
    strong: w("salon|salons|saloon|hair|haircut|hair cut|hair cutting|unisex|beauty parlour|beauty parlor|ladies parlour|gents parlour|makeover|barber|barbers|bridal makeup|beauty clinic"),
    weak: w("beauty|parlour|parlor|looks"),
    dev: /सलून|ब्युटी पार्लर|केशकर्तनालय/,
  },
  cosmetics_shop: { strong: w("cosmetic|cosmetics|perfume|perfumes|fragrance|fragrances") },
  printing_shop: {
    strong: w("xerox|photocopy|photo copy|photocopying|printers|printing|flex|digital print|copy centre|copy center|offset|screen printing|lamination"),
    weak: w("print|prints|graphics"),
    dev: /झेरॉक्स|प्रिंटर्स|प्रिंटिंग/,
  },
  stationery_shop: {
    strong: w("stationery|stationary|stationers|stationer|stationeries|stationaries|office supplies|paper mart|art supplies|school supplies"),
    dev: /स्टेशनरी/,
  },
  bookshop: {
    strong: w("books|book depot|book store|book stall|book shop|book centre|book center|book house|book gallery|book agency|book agencies|bookstore|bookshop|booksellers|book sellers|pustak|pustake|granth|kitab|kitabghar|news agency|newspaper agency"),
    weak: w("book|magazines"),
    dev: /पुस्तक|ग्रंथ|बुक/,
  },
  supermarket: {
    strong: w("supermarket|super market|hypermarket|d mart|dmart|big bazaar|star bazaar|reliance fresh|reliance smart|more megastore|more supermarket|spencers|spencer s"),
    weak: w("mart|bazaar|bazar|superstore|super store|shoppee|shoppe"),
  },
  grocery_store: {
    strong: w("provision|provisions|kirana|grocery|groceries|general store|general stores|dry fruit|dry fruits|dryfruits|masale|masala depot|masala store|spices|oil depot|oil store|grain|grains|anaj|dhanya|flour mill|atta chakki|chakki"),
    dev: /किराणा|किराना|प्रोव्हिजन/,
  },
  convenience_store: { strong: w("paan|pan shop|pan stall|pan corner|tobacco|daily needs") },
  dairy_shop: { strong: w("dairy|dairies|milk"), dev: /दूध|डेअरी|डेरी/ },
  produce_shop: { strong: /(?<!dry )\b(?:fruit|fruits|vegetable|vegetables|sabzi|sabji|bhaji mandai)\b/ },
  bakery: {
    strong: w("bakery|bakeries|bakers|bake|bakes|cake|cakes|cake shop|patisserie|bread|breads|confectionery|confectioners"),
    dev: /बेकरी/,
  },
  dessert_shop: {
    strong: w("ice cream|icecream|ice creams|kulfi|gelato|sweets|sweet mart|sweet home|mithai|halwai|juice|juices|falooda|dessert|desserts|chocolate|chocolates|mastani"),
    dev: /मिठाई|स्वीट/,
  },
  tea_shop: { strong: w("tea|chai|amruttulya|tea stall|tea house"), dev: /अमृततुल्य|चहा/ },
  cafe: { strong: w("cafe|cafes|caf|coffee|cafeteria|espresso") },
  fast_food: { strong: w("pizza|pizzas|burger|burgers|vada pav|vadapav|wada pav|pav bhaji|chaat|momo|momos|shawarma|sandwich|sandwiches|frankie|kfc|mcdonald s|dominos|domino s") },
  restaurant: {
    strong: w("restaurant|restaurants|resto|dhaba|bhojnalaya|bhojanalay|bhojanalaya|bhojnalay|dining|diner|mess|thali|biryani|misal|kitchen|eatery|bistro|grill|pure veg|veg|non veg|chinese|punjabi|south indian|udupi"),
    weak: w("hotel|foods|snacks"),
    dev: /भोजनालय|उपाहारगृह|मिसळ/,
  },
  footwear_store: { strong: w("shoe|shoes|footwear|footwears|chappal|chappals|sandals|slippers") },
  boutique: { strong: w("boutique|boutiques") },
  tailor: { strong: w("tailor|tailors|tailoring|alteration|alterations|stitching|darzi") },
  clothing_store: {
    strong: w("garment|garments|clothing|clothes|cloth|apparel|apparels|readymade|saree|sarees|saris|textile|textiles|kurti|kurtis|jeans|ethnic wear|menswear|kidswear|hosiery|lingerie|uniform|uniforms"),
    weak: w("fashion|fashions|collection|collections|wear|dresses"),
  },
  accessories_store: { strong: w("jeweller|jewellers|jeweler|jewelers|jewellery|jewelry|saraf|sarafa|imitation jewellery|bangles|watches") },
  nutrition_store: { strong: w("nutrition|supplement|supplements|protein|whey") },
  sportswear_shop: { strong: w("sports shop|sports store|sports goods|sporting goods|sportswear|decathlon") },
  hostel: { strong: w("hostel|hostels|paying guest|stanza living|zolo") },
  coworking: { strong: w("coworking|co working|cowork|workspace|work space|wework|awfis|innov8|91springboard") },
};

/** Types considered the same business for agreement purposes (switching inside a family is harmless). */
const FAMILY: Record<string, string> = {
  salon: "care", barber: "care", beauty_studio: "care",
  restaurant: "eat", cafe: "eat", fast_food: "eat", tea_shop: "eat",
  grocery_store: "grocery", supermarket: "grocery",
  bookshop: "books", stationery_shop: "books",
  pharmacy: "pharmacy", medical_store: "pharmacy",
  clothing_store: "clothes", boutique: "clothes",
  gym: "gym", college: "college", school: "school",
};
const family = (t: string) => FAMILY[t] ?? t;

/** When several types match, the more specific / more decisive one wins. */
const PRIORITY = [
  "hospital", "college", "school", "library", "coaching_centre", "diagnostic_centre", "clinic", "physiotherapy", "pharmacy",
  "gym", "yoga_studio", "pilates_studio", "sports_centre", "spa", "salon", "cosmetics_shop",
  "printing_shop", "stationery_shop", "bookshop", "supermarket", "grocery_store", "dairy_shop", "produce_shop", "convenience_store",
  "bakery", "dessert_shop", "tea_shop", "cafe", "fast_food", "restaurant",
  "footwear_store", "boutique", "tailor", "clothing_store", "accessories_store", "nutrition_store", "sportswear_shop",
  "hostel", "coworking",
];

/** Names that say "this is a kind of business LocalScout doesn't cover". */
const VETO = w(
  "plastic|plastics|hardware|electrical|electricals|electronics|mobile|mobiles|water|aqua|purifier|purifiers|real estate|realty|realtors|properties|property|builder|builders|developer|developers|construction|constructions|infra|tours|travels|travel|motors|automobile|automobiles|garage|tyre|tyres|consultant|consultants|consultancy|infotech|software|technologies|solutions|logistics|courier|transport|transports|packers|movers|insurance|finance|finserv|bank|atm|toy|toys|furniture|furnishing|furnishings|interior|interiors|modular|paint|paints|tiles|sanitary|ceramics|cement|steel|glass|plywood|timber|machinery|industries|fabrication|toilet|toilets|sulabh|souchalay|shauchalay|public convenience|urinal|temple|mandir|masjid|church|statue|putala|bus stop|bus stand|petrol pump|police",
);

/** Hard rules: checked first, always win. */
const HARD: { re: RegExp; to: string; reason: string }[] = [
  { re: w("dental lab|dental labs|dental laboratory"), to: "unclassified", reason: "dental lab (supplies dentists, not patients)" },
  { re: w("driving school|motor driving|motor training|driving training"), to: "unclassified", reason: "driving school (not a school or coaching class)" },
  { re: w("toy library|toy libraries"), to: "unclassified", reason: "toy library (rents toys, not books)" },
];

/**
 * Overture categories that reach one of our types only through a too-broad parent category
 * (found with an audit of all three cities). The name can still rescue a business ("XYZ Book Depot").
 */
export const EXCLUDED_SOURCE: Record<string, string> = {
  video_game_store: "gaming shop/arcade, not a bookshop",
  music_and_dvd_store: "music/DVD shop, not a bookshop",
  newspaper_and_magazines_store: "news agency or media company, not a bookshop",
  packing_supply_store: "packers & movers / packaging, not stationery",
  bike_store: "bicycle or bike shop, not sportswear",
  hunting_and_fishing_store: "fish market / outdoor gear, not sportswear",
  marriage_or_relationship_counseling: "matrimonial service, not a clinic",
  nursing: "nurse bureau / home-care agency, not a clinic",
  aromatherapy: "aroma products shop, not a clinic",
  dental_supply_store: "supplies dentists, not a medical store",
};

/** Source types that describe places, not shops: only hard rules apply to them. */
const NAME_EXEMPT = new Set(["residential", "possible_residential", "office", "shopping_centre", "entertainment"]);
/** Institutions are rarely mis-tagged as a trade; a name containing "mandir" etc. is no reason to drop them. */
const VETO_EXEMPT = new Set(["school", "college", "hospital", "library", "hostel", "coworking"]);

/** Overture categories that are too vague to trust over the name. */
export const VAGUE_SOURCE = new Set([
  "education", "educational_service", "fitness_trainer", "personal_or_beauty_service", "sport_or_fitness_facility",
  "arts_and_entertainment", "fashion_and_apparel_store", "historic_site", "outpatient_care_facility", "counseling", "psychology",
]);

export type ClassifyInput = {
  name: string;
  sourcePlaceType: string;      // type the source category mapped to
  sourceCategory: string | null; // the source's own most specific category (Overture taxonomy.primary)
  sourceMatchedDirectly: boolean; // false when the type came from a parent category in the hierarchy
};
export type ClassifyResult = { placeType: string; confidence: number; method: string; reason: string };

function matches(name: string, norm: string): { strong: string[]; weak: string[] } {
  const strong: string[] = [], weak: string[] = [];
  for (const t of PRIORITY) {
    const s = SIGNALS[t];
    if (s.strong.test(norm) || (s.dev?.test(name) ?? false)) strong.push(t);
    else if (s.weak?.test(norm)) weak.push(t);
  }
  return { strong, weak };
}

export function classify(i: ClassifyInput): ClassifyResult {
  const norm = normalizeName(i.name);
  const src = i.sourcePlaceType;

  for (const h of HARD) if (h.re.test(norm)) return { placeType: h.to, confidence: 0.9, method: "rule", reason: h.reason };
  if (NAME_EXEMPT.has(src)) return { placeType: src, confidence: 0.7, method: "source", reason: `source says ${i.sourceCategory ?? src}` };

  const vague = !i.sourceMatchedDirectly || VAGUE_SOURCE.has(i.sourceCategory ?? "");
  const { strong, weak } = matches(i.name, norm);

  const excluded = EXCLUDED_SOURCE[i.sourceCategory ?? ""];
  if (excluded)
    return strong.length
      ? { placeType: strong[0], confidence: 0.75, method: "name", reason: `name says ${strong[0]}; source category ${i.sourceCategory} is ${excluded}` }
      : { placeType: "unclassified", confidence: 0.8, method: "rule", reason: `source category ${i.sourceCategory}: ${excluded}` };
  const fam = family(src);

  if (strong.some((t) => family(t) === fam))
    return { placeType: src, confidence: 0.95, method: "source+name", reason: `name and source agree (${src})` };
  if (strong.length)
    return { placeType: strong[0], confidence: 0.8, method: "name", reason: `name says ${strong[0]}; source said ${i.sourceCategory ?? src}` };
  if (weak.some((t) => family(t) === fam))
    return { placeType: src, confidence: 0.85, method: "source+name", reason: `name loosely agrees (${src})` };
  if (!VETO_EXEMPT.has(src) && VETO.test(norm))
    return { placeType: "unclassified", confidence: 0.7, method: "vetoed", reason: `name points to a business outside our categories ("${norm.match(VETO)![0]}"); source said ${i.sourceCategory ?? src}` };
  if (vague && weak.length)
    return { placeType: weak[0], confidence: 0.6, method: "name", reason: `vague source (${i.sourceCategory ?? src}); name suggests ${weak[0]}` };
  return {
    placeType: src, confidence: vague ? 0.5 : 0.7, method: "source",
    reason: vague ? `only a vague source category (${i.sourceCategory ?? src})` : `source says ${i.sourceCategory ?? src}`,
  };
}
