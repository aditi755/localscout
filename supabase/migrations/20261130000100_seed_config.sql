-- Seed configuration: cities, categories, internal place types, source mappings, relationships.
-- All of this is data, not code: edit rows to change analysis behaviour.

-- ---------------------------------------------------------------------------
-- Cities (approximate metro bounding boxes)
-- ---------------------------------------------------------------------------
insert into cities (name, slug, state, bbox, centre) values
  ('Delhi NCR', 'delhi-ncr', 'Delhi',       st_makeenvelope(76.84, 28.38, 77.55, 28.90, 4326), st_point(77.2090, 28.6139, 4326)::geography),
  ('Mumbai',    'mumbai',    'Maharashtra', st_makeenvelope(72.77, 18.89, 73.10, 19.30, 4326), st_point(72.8777, 19.0760, 4326)::geography),
  ('Bengaluru', 'bengaluru', 'Karnataka',   st_makeenvelope(77.45, 12.83, 77.80, 13.14, 4326), st_point(77.5946, 12.9716, 4326)::geography),
  ('Pune',      'pune',      'Maharashtra', st_makeenvelope(73.70, 18.40, 74.02, 18.72, 4326), st_point(73.8567, 18.5204, 4326)::geography),
  ('Hyderabad', 'hyderabad', 'Telangana',   st_makeenvelope(78.30, 17.28, 78.62, 17.56, 4326), st_point(78.4867, 17.3850, 4326)::geography),
  ('Chennai',   'chennai',   'Tamil Nadu',  st_makeenvelope(80.12, 12.90, 80.32, 13.20, 4326), st_point(80.2707, 13.0827, 4326)::geography);

-- ---------------------------------------------------------------------------
-- The 9 business categories
-- ---------------------------------------------------------------------------
insert into business_categories (slug, name, sort_order, description) values
  ('kirana-grocery',      'Kirana / Grocery Store',             1, 'Neighbourhood grocery, general and kirana stores'),
  ('stationery-books',    'Stationery / Bookshop / Printing',   2, 'Stationery, books, office supplies, printing and photocopy'),
  ('salon-personal-care', 'Salon / Barber / Personal Care',     3, 'Salons, barbers, beauty and personal care'),
  ('gym-fitness',         'Gym / Fitness Centre',               4, 'Gyms and fitness centres'),
  ('coaching-tuition',    'Coaching / Tuition Centre',          5, 'Coaching, tuition and test preparation'),
  ('cafe-restaurant',     'Café / Restaurant / Bakery',         6, 'Cafés, restaurants and bakeries'),
  ('pharmacy',            'Pharmacy / Medical Store',           7, 'Pharmacies, chemists and medical stores'),
  ('clothing-footwear',   'Clothing / Footwear Store',          8, 'Clothing, boutiques and footwear'),
  ('clinic-diagnostic',   'Clinic / Diagnostic Centre',         9, 'Clinics, diagnostic centres and specialty care');

-- ---------------------------------------------------------------------------
-- Internal place types
-- ---------------------------------------------------------------------------
insert into place_types (slug, name, "group") values
  -- grocery & food retail
  ('grocery_store',       'Grocery / kirana store',        'retail'),
  ('supermarket',         'Supermarket',                   'retail'),
  ('convenience_store',   'Convenience store / mini mart', 'retail'),
  ('dairy_shop',          'Dairy shop',                    'retail'),
  ('produce_shop',        'Fruit & vegetable shop',        'retail'),
  -- stationery
  ('stationery_shop',     'Stationery / office supplies',  'retail'),
  ('bookshop',            'Bookshop',                      'retail'),
  ('printing_shop',       'Printing / photocopy',          'services'),
  -- personal care
  ('salon',               'Salon',                         'personal_care'),
  ('barber',              'Barber',                        'personal_care'),
  ('beauty_studio',       'Beauty / nail studio',          'personal_care'),
  ('spa',                 'Spa',                           'personal_care'),
  ('cosmetics_shop',      'Cosmetics shop',                'retail'),
  -- fitness
  ('gym',                 'Gym / fitness centre',          'fitness'),
  ('yoga_studio',         'Yoga studio',                   'fitness'),
  ('pilates_studio',      'Pilates studio',                'fitness'),
  ('sports_centre',       'Sports centre',                 'fitness'),
  ('physiotherapy',       'Physiotherapy clinic',          'health'),
  ('nutrition_store',     'Nutrition / health food store', 'retail'),
  ('sportswear_shop',     'Sportswear / sporting goods',   'retail'),
  -- education
  ('coaching_centre',     'Coaching / tuition centre',     'education'),
  ('school',              'School',                        'education'),
  ('college',             'College / university',          'education'),
  ('library',             'Library',                       'education'),
  ('hostel',              'Hostel / student accommodation','demand'),
  -- food & drink
  ('cafe',                'Café',                          'food'),
  ('restaurant',          'Restaurant',                    'food'),
  ('bakery',              'Bakery',                        'food'),
  ('fast_food',           'Fast food',                     'food'),
  ('tea_shop',            'Tea shop',                      'food'),
  ('dessert_shop',        'Dessert / sweets / juice',      'food'),
  -- health
  ('pharmacy',            'Pharmacy / chemist',            'health'),
  ('medical_store',       'Medical supply store',          'health'),
  ('clinic',              'Clinic',                        'health'),
  ('diagnostic_centre',   'Diagnostic centre / lab',       'health'),
  ('hospital',            'Hospital',                      'health'),
  -- clothing
  ('clothing_store',      'Clothing store',                'retail'),
  ('boutique',            'Boutique',                      'retail'),
  ('footwear_store',      'Footwear store',                'retail'),
  ('tailor',              'Tailoring',                     'services'),
  ('accessories_store',   'Accessories / jewellery',       'retail'),
  -- demand indicators / context
  ('office',              'Office / company',              'demand'),
  ('coworking',           'Coworking space',               'demand'),
  ('residential',         'Residential complex',           'demand'),
  ('possible_residential','Landmark or housing society (uncertain label)', 'demand'),
  ('shopping_centre',     'Shopping centre / market',      'demand'),
  ('entertainment',       'Entertainment venue',           'demand');

-- ---------------------------------------------------------------------------
-- Overture taxonomy -> place type.
-- Matching: the place's taxonomy.primary is tried first, then each ancestor in
-- taxonomy.hierarchy from most to least specific. First match wins.
-- A key prefixed with '=' matches taxonomy.primary only (never as an ancestor).
-- ---------------------------------------------------------------------------
insert into source_category_map (source_name, source_category, place_type) values
  ('overture', 'grocery_store', 'grocery_store'),
  ('overture', 'indian_grocery_store', 'grocery_store'),
  ('overture', 'organic_grocery_store', 'grocery_store'),
  ('overture', 'ethical_grocery_store', 'grocery_store'),
  ('overture', 'international_grocery_store', 'grocery_store'),
  ('overture', 'supermarket', 'supermarket'),
  ('overture', 'hypermarket', 'supermarket'),
  ('overture', 'convenience_store', 'convenience_store'),
  ('overture', 'dairy_store', 'dairy_shop'),
  ('overture', 'produce_store', 'produce_shop'),
  ('overture', 'farmers_market', 'produce_shop'),

  ('overture', 'cards_and_stationery_store', 'stationery_shop'),
  ('overture', 'office_supply_store', 'stationery_shop'),
  ('overture', 'business_office_supplies_and_stationery', 'stationery_shop'),
  ('overture', 'educational_supply_store', 'stationery_shop'),
  ('overture', 'bookstore', 'bookshop'),
  ('overture', 'books_music_and_video_store', 'bookshop'),
  ('overture', 'printing_service', 'printing_shop'),
  ('overture', 'copy_shop', 'printing_shop'),

  ('overture', 'beauty_salon', 'salon'),
  ('overture', 'hair_salon', 'salon'),
  ('overture', 'barber', 'barber'),
  ('overture', 'nail_salon', 'beauty_studio'),
  ('overture', 'makeup_artist', 'beauty_studio'),
  ('overture', 'eyebrow_service', 'beauty_studio'),
  ('overture', 'hair_removal', 'beauty_studio'),
  ('overture', '=personal_or_beauty_service', 'beauty_studio'),
  ('overture', 'spa', 'spa'),
  ('overture', 'day_spa', 'spa'),
  ('overture', 'health_spa', 'spa'),
  ('overture', 'medical_spa', 'spa'),
  ('overture', 'beauty_supply_store', 'cosmetics_shop'),
  ('overture', 'cosmetics_and_fragrance_store', 'cosmetics_shop'),

  ('overture', 'gym', 'gym'),
  ('overture', 'fitness_trainer', 'gym'),
  ('overture', 'yoga_studio', 'yoga_studio'),
  ('overture', 'pilates_studio', 'pilates_studio'),
  ('overture', 'martial_arts_club', 'sports_centre'),
  ('overture', 'gymnastics_center', 'sports_centre'),
  ('overture', 'sports_club_and_league', 'sports_centre'),
  ('overture', '=sport_or_fitness_facility', 'sports_centre'),
  ('overture', 'physical_medicine_and_rehabilitation', 'physiotherapy'),
  ('overture', 'physical_therapy', 'physiotherapy'),
  ('overture', 'health_food_store', 'nutrition_store'),
  ('overture', 'nutrition_service', 'nutrition_store'),
  ('overture', 'sportswear_store', 'sportswear_shop'),
  ('overture', 'sporting_goods_store', 'sportswear_shop'),

  ('overture', 'tutoring_service', 'coaching_centre'),
  ('overture', 'test_preparation', 'coaching_centre'),
  ('overture', 'computer_coaching', 'coaching_centre'),
  ('overture', 'language_school', 'coaching_centre'),
  ('overture', '=educational_service', 'coaching_centre'),
  ('overture', '=education', 'coaching_centre'),
  ('overture', 'college_university', 'college'),
  ('overture', 'vocational_and_technical_school', 'college'),
  ('overture', 'medical_school', 'college'),
  ('overture', 'business_school', 'college'),
  ('overture', 'school', 'school'),
  ('overture', 'library', 'library'),
  ('overture', 'hostel', 'hostel'),
  ('overture', 'student_union', 'hostel'),

  ('overture', 'cafe', 'cafe'),
  ('overture', 'coffee_shop', 'cafe'),
  ('overture', 'internet_cafe', 'cafe'),
  ('overture', 'restaurant', 'restaurant'),
  ('overture', 'bakery', 'bakery'),
  ('overture', 'fast_food_restaurant', 'fast_food'),
  ('overture', 'food_truck_stand', 'fast_food'),
  ('overture', 'food_court', 'fast_food'),
  ('overture', 'tea_room', 'tea_shop'),
  ('overture', 'bubble_tea_shop', 'tea_shop'),
  ('overture', 'dessert_shop', 'dessert_shop'),
  ('overture', 'indian_sweets_shop', 'dessert_shop'),
  ('overture', 'ice_cream_shop', 'dessert_shop'),
  ('overture', 'smoothie_juice_bar', 'dessert_shop'),

  ('overture', 'pharmacy', 'pharmacy'),
  ('overture', 'pharmacy_and_drug_store', 'pharmacy'),
  ('overture', 'drugstore', 'pharmacy'),
  ('overture', 'medical_supply_store', 'medical_store'),
  ('overture', 'doctors_office', 'clinic'),
  ('overture', 'dental_clinic', 'clinic'),
  ('overture', 'pediatric_clinic', 'clinic'),
  ('overture', 'vision_or_eye_care_clinic', 'clinic'),
  ('overture', 'fertility_clinic', 'clinic'),
  ('overture', 'public_health_clinic', 'clinic'),
  ('overture', 'dialysis_clinic', 'clinic'),
  ('overture', 'outpatient_care_facility', 'clinic'),
  ('overture', 'diagnostic_imaging', 'diagnostic_centre'),
  ('overture', 'laboratory_testing', 'diagnostic_centre'),
  ('overture', 'diagnostics_imaging_or_lab_service', 'diagnostic_centre'),
  ('overture', 'hospital', 'hospital'),

  ('overture', 'clothing_store', 'clothing_store'),
  ('overture', 'clothing_company', 'clothing_store'),
  ('overture', 'department_store', 'shopping_centre'),
  ('overture', 'fashion_boutique', 'boutique'),
  ('overture', 'designer_clothing', 'boutique'),
  ('overture', 'traditional_clothing', 'boutique'),
  ('overture', 'shoe_store', 'footwear_store'),
  ('overture', 'tailor', 'tailor'),
  ('overture', 'sewing_and_alterations', 'tailor'),
  ('overture', 'fashion_accessories_store', 'accessories_store'),
  ('overture', 'jewelry_store', 'accessories_store'),
  ('overture', '=fashion_and_apparel_store', 'clothing_store'),

  ('overture', 'corporate_or_business_office', 'office'),
  ('overture', 'coworking_space', 'coworking'),
  ('overture', 'apartment', 'residential'),
  ('overture', 'condominium', 'residential'),
  ('overture', 'housing_cooperative', 'residential'),
  ('overture', '=historic_site', 'possible_residential'),
  ('overture', 'shopping_mall', 'shopping_centre'),
  ('overture', 'flea_market', 'shopping_centre'),
  ('overture', 'movie_theater', 'entertainment'),
  ('overture', 'theatre_venue', 'entertainment'),
  ('overture', '=arts_and_entertainment', 'entertainment');

-- ---------------------------------------------------------------------------
-- Category relationships (PRD section 3.2)
-- ---------------------------------------------------------------------------
insert into category_relationships (business_category_id, related_place_type, relationship_type)
select bc.id, r.place_type, r.rel
from (values
  ('kirana-grocery', 'grocery_store', 'direct'),
  ('kirana-grocery', 'supermarket', 'direct'),
  ('kirana-grocery', 'convenience_store', 'indirect'),
  ('kirana-grocery', 'dairy_shop', 'complementary'),
  ('kirana-grocery', 'bakery', 'complementary'),
  ('kirana-grocery', 'produce_shop', 'complementary'),
  ('kirana-grocery', 'residential', 'demand_indicator'),
  ('kirana-grocery', 'possible_residential', 'demand_indicator'),
  ('kirana-grocery', 'school', 'demand_indicator'),
  ('kirana-grocery', 'office', 'demand_indicator'),

  ('stationery-books', 'stationery_shop', 'direct'),
  ('stationery-books', 'bookshop', 'direct'),
  ('stationery-books', 'printing_shop', 'indirect'),
  ('stationery-books', 'school', 'complementary'),
  ('stationery-books', 'college', 'complementary'),
  ('stationery-books', 'coaching_centre', 'complementary'),
  ('stationery-books', 'library', 'complementary'),
  ('stationery-books', 'hostel', 'demand_indicator'),
  ('stationery-books', 'office', 'demand_indicator'),
  ('stationery-books', 'coworking', 'demand_indicator'),

  ('salon-personal-care', 'salon', 'direct'),
  ('salon-personal-care', 'barber', 'direct'),
  ('salon-personal-care', 'beauty_studio', 'indirect'),
  ('salon-personal-care', 'spa', 'indirect'),
  ('salon-personal-care', 'cosmetics_shop', 'complementary'),
  ('salon-personal-care', 'clothing_store', 'complementary'),
  ('salon-personal-care', 'boutique', 'complementary'),
  ('salon-personal-care', 'residential', 'demand_indicator'),
  ('salon-personal-care', 'possible_residential', 'demand_indicator'),
  ('salon-personal-care', 'office', 'demand_indicator'),
  ('salon-personal-care', 'shopping_centre', 'demand_indicator'),

  ('gym-fitness', 'gym', 'direct'),
  ('gym-fitness', 'yoga_studio', 'indirect'),
  ('gym-fitness', 'pilates_studio', 'indirect'),
  ('gym-fitness', 'sports_centre', 'indirect'),
  ('gym-fitness', 'physiotherapy', 'complementary'),
  ('gym-fitness', 'nutrition_store', 'complementary'),
  ('gym-fitness', 'sportswear_shop', 'complementary'),
  ('gym-fitness', 'residential', 'demand_indicator'),
  ('gym-fitness', 'possible_residential', 'demand_indicator'),
  ('gym-fitness', 'office', 'demand_indicator'),
  ('gym-fitness', 'college', 'demand_indicator'),

  ('coaching-tuition', 'coaching_centre', 'direct'),
  ('coaching-tuition', 'school', 'complementary'),
  ('coaching-tuition', 'college', 'complementary'),
  ('coaching-tuition', 'hostel', 'complementary'),
  ('coaching-tuition', 'library', 'complementary'),
  ('coaching-tuition', 'stationery_shop', 'complementary'),
  ('coaching-tuition', 'bookshop', 'complementary'),
  ('coaching-tuition', 'residential', 'demand_indicator'),
  ('coaching-tuition', 'possible_residential', 'demand_indicator'),

  ('cafe-restaurant', 'cafe', 'direct'),
  ('cafe-restaurant', 'restaurant', 'direct'),
  ('cafe-restaurant', 'bakery', 'direct'),
  ('cafe-restaurant', 'fast_food', 'indirect'),
  ('cafe-restaurant', 'tea_shop', 'indirect'),
  ('cafe-restaurant', 'dessert_shop', 'indirect'),
  ('cafe-restaurant', 'entertainment', 'complementary'),
  ('cafe-restaurant', 'shopping_centre', 'complementary'),
  ('cafe-restaurant', 'office', 'demand_indicator'),
  ('cafe-restaurant', 'coworking', 'demand_indicator'),
  ('cafe-restaurant', 'college', 'demand_indicator'),
  ('cafe-restaurant', 'hostel', 'demand_indicator'),

  ('pharmacy', 'pharmacy', 'direct'),
  ('pharmacy', 'medical_store', 'direct'),
  ('pharmacy', 'clinic', 'complementary'),
  ('pharmacy', 'hospital', 'complementary'),
  ('pharmacy', 'diagnostic_centre', 'complementary'),
  ('pharmacy', 'residential', 'demand_indicator'),
  ('pharmacy', 'possible_residential', 'demand_indicator'),

  ('clothing-footwear', 'clothing_store', 'direct'),
  ('clothing-footwear', 'boutique', 'direct'),
  ('clothing-footwear', 'footwear_store', 'direct'),
  ('clothing-footwear', 'tailor', 'complementary'),
  ('clothing-footwear', 'accessories_store', 'complementary'),
  ('clothing-footwear', 'shopping_centre', 'complementary'),
  ('clothing-footwear', 'residential', 'demand_indicator'),
  ('clothing-footwear', 'possible_residential', 'demand_indicator'),

  ('clinic-diagnostic', 'clinic', 'direct'),
  ('clinic-diagnostic', 'diagnostic_centre', 'direct'),
  ('clinic-diagnostic', 'physiotherapy', 'indirect'),
  ('clinic-diagnostic', 'pharmacy', 'complementary'),
  ('clinic-diagnostic', 'medical_store', 'complementary'),
  ('clinic-diagnostic', 'hospital', 'complementary'),
  ('clinic-diagnostic', 'residential', 'demand_indicator'),
  ('clinic-diagnostic', 'possible_residential', 'demand_indicator')
) as r(cat, place_type, rel)
join business_categories bc on bc.slug = r.cat;
