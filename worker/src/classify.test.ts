// Unit tests for classify.ts, built from real mis-categorised rows seen in Pune (Kothrud).
// Usage: npm run test-classify
import assert from "node:assert/strict";
import { classify } from "./classify.ts";

type Case = [name: string, sourcePlaceType: string, sourceCategory: string, expected: string];
const direct = (c: string) => !["education", "educational_service", "personal_or_beauty_service", "sport_or_fitness_facility"].includes(c);

const cases: Case[] = [
  // wrong trade -> fixed
  ["Sachin Sathes Classes of Engineering Maths", "gym", "fitness_trainer", "coaching_centre"],
  ["Bhides Science Classes", "gym", "fitness_trainer", "coaching_centre"],
  ["Bharatiya Vidya Bhavan Secondary", "coaching_centre", "education", "school"],
  ["Bal Education School", "coaching_centre", "education", "school"],
  ["Viva Institute of Hotel Management", "coaching_centre", "education", "college"],
  ["MES Personality Development Center", "clinic", "counseling", "coaching_centre"],
  ["Choice Health Club", "clinic", "outpatient_care_facility", "gym"],
  ["Meera Medical", "clinic", "outpatient_care_facility", "pharmacy"],
  ["Patanjali Chikitsalay", "grocery_store", "indian_grocery_store", "clinic"],
  ["Amul Milk Dairy", "grocery_store", "grocery_store", "dairy_shop"],
  ["Paramount Ice Cream", "bakery", "bakery", "dessert_shop"],
  ["Suyash Hospital", "clinic", "doctors_office", "hospital"],
  // not a business we cover -> unclassified
  ["Indian Dental Lab", "diagnostic_centre", "laboratory_testing", "unclassified"],
  ["Dentech Dental Lab", "clinic", "dental_clinic", "unclassified"],
  ["Crystal Aquagreen - Experience Center | Water Purifier", "printing_shop", "printing_service", "unclassified"],
  ["Toyzinga - Toy Library, Pune", "bookshop", "bookstore", "unclassified"],
  ["Balaji Trading and Plastics", "grocery_store", "grocery_store", "unclassified"],
  ["Pioneer Solutions", "bookshop", "newspaper_and_magazines_store", "unclassified"],
  ["Sulabh Souchalay", "convenience_store", "convenience_store", "unclassified"],
  // correct already -> kept
  ["Ganesh Book and Stationery", "bookshop", "bookstore", "bookshop"],
  ["राजहंस पुस्तक पेठ", "bookshop", "bookstore", "bookshop"],
  ["Pratidnya Printers", "printing_shop", "printing_service", "printing_shop"],
  ["Pune fitness Academy, Ideal Colony, Kothrud", "gym", "gym", "gym"],
  ["Bodywizard Fitness Academy By Rakesh Udiyar", "gym", "gym", "gym"],
  ["Nutrition and Fitness Center", "gym", "gym", "gym"],
  ["Khilare Veg Nonveg Restaurant", "cafe", "cafe", "cafe"],
  ["Burger King", "restaurant", "burger_restaurant", "restaurant"],
  ["Dr. Bokil's Dental Clinic", "clinic", "dental_clinic", "clinic"],
  ["Vijay Provision Store", "grocery_store", "grocery_store", "grocery_store"],
  ["Bal Shikshan Mandir", "school", "school", "school"],
  ["Kaizen Academy", "coaching_centre", "educational_service", "coaching_centre"],
  ["Apple UniSex Salon - Salon In Kothrud", "salon", "beauty_salon", "salon"],
  ["Kotak Mahindra Bank", "office", "corporate_or_business_office", "office"],
  ["Shubham Dining Hall", "restaurant", "indian_restaurant", "restaurant"],
  ["Sugardough", "cafe", "cafe", "cafe"],
  // regressions found in the first Pune dry run
  ["Mayur Medical and General Stores", "pharmacy", "pharmacy", "pharmacy"],
  ["iRUS - Institute of Robotic Uro-oncology and Surgery", "clinic", "outpatient_care_facility", "clinic"],
  ["Dada Laser Eye Institute", "clinic", "outpatient_care_facility", "clinic"],
  ["Mit-Wpu School of Public Policy", "college", "college_university", "college"],
  ["Kulkarnis Motor Driving School", "college", "vocational_and_technical_school", "unclassified"],
  ["Somnath Masala Doodh", "restaurant", "restaurant", "restaurant"],
  ["NJs basketball academy", "gym", "fitness_trainer", "sports_centre"],
  ["Krishna Beauty Clinic", "salon", "beauty_salon", "salon"],
  ["Bal Shishu Mandir", "coaching_centre", "education", "school"],
];

let failed = 0;
for (const [name, src, cat, expected] of cases) {
  const r = classify({ name, sourcePlaceType: src, sourceCategory: cat, sourceMatchedDirectly: direct(cat) });
  try {
    assert.equal(r.placeType, expected);
  } catch {
    failed++;
    console.log(`FAIL  ${name}  (${src}) -> ${r.placeType}, expected ${expected}  [${r.reason}]`);
  }
}
console.log(`${cases.length - failed}/${cases.length} passed`);
if (failed) process.exit(1);
