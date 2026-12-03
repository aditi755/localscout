// Well-known names that Overture and OpenStreetMap don't have as a point. The spellings are matched
// against business names and addresses, and the name is placed at the median position of the matches.
// Spellings must be written the way normalizeName() returns them: lower case, no punctuation.
// Leave out "... Road" names: search matches similar spellings, so "Dehu Road" would suggest "FC Road".
// Names whose businesses are too scattered are skipped by the import (see MAX_SPREAD_M there).
export const EXTRA_LOCALITIES: Record<string, Record<string, string[]>> = {
  pune: {
    Kothrud: ["kothrud"],
    Camp: ["camp pune", "pune camp", "camp area"],
    Magarpatta: ["magarpatta"],
    Amanora: ["amanora"],
    NIBM: ["nibm"],
    Undri: ["undri"],
    Wanowrie: ["wanowrie", "wanowri", "wanorie"],
    Bibwewadi: ["bibwewadi", "bibvewadi", "bibewadi"],
    Dhankawadi: ["dhankawadi", "dhankavdi", "dhankwadi"],
    Ambegaon: ["ambegaon"],
    Narhe: ["narhe"],
    Lohegaon: ["lohegaon", "lohgaon"],
    Akurdi: ["akurdi"],
    Moshi: ["moshi"],
    Chikhali: ["chikhali", "chikhli"],
    Bopodi: ["bopodi"],
    "Market Yard": ["market yard", "marketyard"],
    Parvati: ["parvati"],
    "Salisbury Park": ["salisbury park"],
    Mohammadwadi: ["mohammadwadi", "mohammed wadi", "mohammad wadi", "mohamadwadi"],
    Dapodi: ["dapodi"],
    Dighi: ["dighi"],
    Charholi: ["charholi"],
    Pisoli: ["pisoli"],
    Handewadi: ["handewadi"],
    "Rasta Peth": ["rasta peth"],
  },
};
