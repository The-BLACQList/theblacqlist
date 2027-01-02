-- =============================================================================
-- Seed File: supabase/seed.sql
-- Product: The BLACQList
-- Description: Reference data for all environments (dev, staging, production).
--              Covers states (51), cities (13), categories (26 top-level +
--              subcategories), and plans (3).
--              Does NOT include test users, listings, media, or collections —
--              those belong in supabase/seeds/005+ files (dev/staging only).
-- Date: 2026-05-10
-- Idempotency: All inserts use ON CONFLICT DO NOTHING — safe to re-run.
-- Dependency order: states → cities → categories → plans
-- =============================================================================

BEGIN;

-- =============================================================================
-- SECTION 1: STATES
-- All 50 US states + District of Columbia (51 rows).
-- UNIQUE constraint on code prevents duplicates on re-run.
-- =============================================================================

INSERT INTO states (id, name, code, country) VALUES
  (gen_random_uuid(), 'Alabama',              'AL', 'US'),
  (gen_random_uuid(), 'Alaska',               'AK', 'US'),
  (gen_random_uuid(), 'Arizona',              'AZ', 'US'),
  (gen_random_uuid(), 'Arkansas',             'AR', 'US'),
  (gen_random_uuid(), 'California',           'CA', 'US'),
  (gen_random_uuid(), 'Colorado',             'CO', 'US'),
  (gen_random_uuid(), 'Connecticut',          'CT', 'US'),
  (gen_random_uuid(), 'Delaware',             'DE', 'US'),
  (gen_random_uuid(), 'District of Columbia', 'DC', 'US'),
  (gen_random_uuid(), 'Florida',              'FL', 'US'),
  (gen_random_uuid(), 'Georgia',              'GA', 'US'),
  (gen_random_uuid(), 'Hawaii',               'HI', 'US'),
  (gen_random_uuid(), 'Idaho',                'ID', 'US'),
  (gen_random_uuid(), 'Illinois',             'IL', 'US'),
  (gen_random_uuid(), 'Indiana',              'IN', 'US'),
  (gen_random_uuid(), 'Iowa',                 'IA', 'US'),
  (gen_random_uuid(), 'Kansas',               'KS', 'US'),
  (gen_random_uuid(), 'Kentucky',             'KY', 'US'),
  (gen_random_uuid(), 'Louisiana',            'LA', 'US'),
  (gen_random_uuid(), 'Maine',                'ME', 'US'),
  (gen_random_uuid(), 'Maryland',             'MD', 'US'),
  (gen_random_uuid(), 'Massachusetts',        'MA', 'US'),
  (gen_random_uuid(), 'Michigan',             'MI', 'US'),
  (gen_random_uuid(), 'Minnesota',            'MN', 'US'),
  (gen_random_uuid(), 'Mississippi',          'MS', 'US'),
  (gen_random_uuid(), 'Missouri',             'MO', 'US'),
  (gen_random_uuid(), 'Montana',              'MT', 'US'),
  (gen_random_uuid(), 'Nebraska',             'NE', 'US'),
  (gen_random_uuid(), 'Nevada',               'NV', 'US'),
  (gen_random_uuid(), 'New Hampshire',        'NH', 'US'),
  (gen_random_uuid(), 'New Jersey',           'NJ', 'US'),
  (gen_random_uuid(), 'New Mexico',           'NM', 'US'),
  (gen_random_uuid(), 'New York',             'NY', 'US'),
  (gen_random_uuid(), 'North Carolina',       'NC', 'US'),
  (gen_random_uuid(), 'North Dakota',         'ND', 'US'),
  (gen_random_uuid(), 'Ohio',                 'OH', 'US'),
  (gen_random_uuid(), 'Oklahoma',             'OK', 'US'),
  (gen_random_uuid(), 'Oregon',               'OR', 'US'),
  (gen_random_uuid(), 'Pennsylvania',         'PA', 'US'),
  (gen_random_uuid(), 'Rhode Island',         'RI', 'US'),
  (gen_random_uuid(), 'South Carolina',       'SC', 'US'),
  (gen_random_uuid(), 'South Dakota',         'SD', 'US'),
  (gen_random_uuid(), 'Tennessee',            'TN', 'US'),
  (gen_random_uuid(), 'Texas',                'TX', 'US'),
  (gen_random_uuid(), 'Utah',                 'UT', 'US'),
  (gen_random_uuid(), 'Vermont',              'VT', 'US'),
  (gen_random_uuid(), 'Virginia',             'VA', 'US'),
  (gen_random_uuid(), 'Washington',           'WA', 'US'),
  (gen_random_uuid(), 'West Virginia',        'WV', 'US'),
  (gen_random_uuid(), 'Wisconsin',            'WI', 'US'),
  (gen_random_uuid(), 'Wyoming',              'WY', 'US')
ON CONFLICT (code) DO NOTHING;


-- =============================================================================
-- SECTION 2: CITIES
-- 13 launch cities (3 primary + 10 secondary).
-- state_id resolved via inline subquery — no PL/pgSQL required.
-- Primary cities: is_active=true, launch_phase='launch'
-- Secondary cities: is_active=false, launch_phase='v1'
-- =============================================================================

-- Atlanta, GA — primary launch city
INSERT INTO cities (name, slug, state_id, metro_area, latitude, longitude, is_active, launch_phase)
VALUES ('Atlanta', 'atlanta-ga', (SELECT id FROM states WHERE code = 'GA'),
        'Atlanta–Sandy Springs–Roswell, GA', 33.748752, -84.387352, true, 'launch')
ON CONFLICT (slug) DO NOTHING;

-- Houston, TX — primary launch city
INSERT INTO cities (name, slug, state_id, metro_area, latitude, longitude, is_active, launch_phase)
VALUES ('Houston', 'houston-tx', (SELECT id FROM states WHERE code = 'TX'),
        'Houston–The Woodlands–Sugar Land, TX', 29.760427, -95.369803, true, 'launch')
ON CONFLICT (slug) DO NOTHING;

-- Chicago, IL — primary launch city
INSERT INTO cities (name, slug, state_id, metro_area, latitude, longitude, is_active, launch_phase)
VALUES ('Chicago', 'chicago-il', (SELECT id FROM states WHERE code = 'IL'),
        'Chicago–Naperville–Elgin, IL-IN-WI', 41.878113, -87.629799, true, 'launch')
ON CONFLICT (slug) DO NOTHING;

-- Washington, DC
INSERT INTO cities (name, slug, state_id, metro_area, latitude, longitude, is_active, launch_phase)
VALUES ('Washington', 'washington-dc', (SELECT id FROM states WHERE code = 'DC'),
        'Washington–Arlington–Alexandria, DC-VA-MD', 38.907192, -77.036873, false, 'v1')
ON CONFLICT (slug) DO NOTHING;

-- Los Angeles, CA
INSERT INTO cities (name, slug, state_id, metro_area, latitude, longitude, is_active, launch_phase)
VALUES ('Los Angeles', 'los-angeles-ca', (SELECT id FROM states WHERE code = 'CA'),
        'Los Angeles–Long Beach–Anaheim, CA', 34.052235, -118.243683, false, 'v1')
ON CONFLICT (slug) DO NOTHING;

-- New York, NY
INSERT INTO cities (name, slug, state_id, metro_area, latitude, longitude, is_active, launch_phase)
VALUES ('New York', 'new-york-ny', (SELECT id FROM states WHERE code = 'NY'),
        'New York–Newark–Jersey City, NY-NJ-PA', 40.712776, -74.005974, false, 'v1')
ON CONFLICT (slug) DO NOTHING;

-- Philadelphia, PA
INSERT INTO cities (name, slug, state_id, metro_area, latitude, longitude, is_active, launch_phase)
VALUES ('Philadelphia', 'philadelphia-pa', (SELECT id FROM states WHERE code = 'PA'),
        'Philadelphia–Camden–Wilmington, PA-NJ-DE-MD', 39.952583, -75.165222, false, 'v1')
ON CONFLICT (slug) DO NOTHING;

-- Dallas, TX
INSERT INTO cities (name, slug, state_id, metro_area, latitude, longitude, is_active, launch_phase)
VALUES ('Dallas', 'dallas-tx', (SELECT id FROM states WHERE code = 'TX'),
        'Dallas–Fort Worth–Arlington, TX', 32.776664, -96.796988, false, 'v1')
ON CONFLICT (slug) DO NOTHING;

-- Detroit, MI
INSERT INTO cities (name, slug, state_id, metro_area, latitude, longitude, is_active, launch_phase)
VALUES ('Detroit', 'detroit-mi', (SELECT id FROM states WHERE code = 'MI'),
        'Detroit–Warren–Dearborn, MI', 42.331427, -83.045754, false, 'v1')
ON CONFLICT (slug) DO NOTHING;

-- Baltimore, MD
INSERT INTO cities (name, slug, state_id, metro_area, latitude, longitude, is_active, launch_phase)
VALUES ('Baltimore', 'baltimore-md', (SELECT id FROM states WHERE code = 'MD'),
        'Baltimore–Columbia–Towson, MD', 39.290385, -76.612189, false, 'v1')
ON CONFLICT (slug) DO NOTHING;

-- Memphis, TN
INSERT INTO cities (name, slug, state_id, metro_area, latitude, longitude, is_active, launch_phase)
VALUES ('Memphis', 'memphis-tn', (SELECT id FROM states WHERE code = 'TN'),
        'Memphis, TN-MS-AR', 35.149532, -90.048981, false, 'v1')
ON CONFLICT (slug) DO NOTHING;

-- New Orleans, LA
INSERT INTO cities (name, slug, state_id, metro_area, latitude, longitude, is_active, launch_phase)
VALUES ('New Orleans', 'new-orleans-la', (SELECT id FROM states WHERE code = 'LA'),
        'New Orleans–Metairie, LA', 29.951065, -90.071533, false, 'v1')
ON CONFLICT (slug) DO NOTHING;

-- Charlotte, NC
INSERT INTO cities (name, slug, state_id, metro_area, latitude, longitude, is_active, launch_phase)
VALUES ('Charlotte', 'charlotte-nc', (SELECT id FROM states WHERE code = 'NC'),
        'Charlotte–Concord–Gastonia, NC-SC', 35.227085, -80.843124, false, 'v1')
ON CONFLICT (slug) DO NOTHING;


-- =============================================================================
-- SECTION 3: CATEGORIES
-- Full category tree: 26 top-level categories + subcategories, two levels
-- deep (a trigger from ticket 313 keeps it that way). Retired rows stay with
-- is_active = false so their ids and old links hold (lib/categories/retired.ts).
-- Insert order: all top-level rows first, then subcategory rows.
-- The parent_id self-reference requires parents to exist before children.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- TOP-LEVEL CATEGORIES (parent_id = NULL)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000001-0000-0000-0000-000000000001', 'Food & Dining',                'food-dining',                 NULL, 1,  true),
  ('c0000001-0000-0000-0000-000000000002', 'Beauty & Grooming',            'beauty-grooming',             NULL, 2,  true),
  ('c0000001-0000-0000-0000-000000000003', 'Wellness & Health',            'wellness-health',             NULL, 3,  true),
  ('c0000001-0000-0000-0000-000000000004', 'Fashion & Apparel',            'fashion-apparel',             NULL, 4,  true),
  ('c0000001-0000-0000-0000-000000000005', 'Professional Services',        'professional-services',       NULL, 5,  true),
  ('c0000001-0000-0000-0000-000000000006', 'Creative & Media',             'creative-media',              NULL, 6,  true),
  ('c0000001-0000-0000-0000-000000000007', 'Home & Living',                'home-living',                 NULL, 7,  true),
  ('c0000001-0000-0000-0000-000000000008', 'Event Services & Entertainment', 'events-entertainment',        NULL, 8,  true),
  ('c0000001-0000-0000-0000-000000000009', 'Education & Tutoring',         'education-tutoring',          NULL, 9,  true),
  ('c0000001-0000-0000-0000-000000000010', 'Automotive',                   'automotive',                  NULL, 10, true),
  ('c0000001-0000-0000-0000-000000000011', 'Childcare & Family',           'childcare-family',            NULL, 11, true),
  ('c0000001-0000-0000-0000-000000000012', 'Spiritual & Community',        'spiritual-community',         NULL, 12, true),
  ('c0000001-0000-0000-0000-000000000013', 'Technology',                   'technology',                  NULL, 13, true),
  ('c0000001-0000-0000-0000-000000000014', 'Healthcare',                   'healthcare',                  NULL, 14, true),
  ('c0000001-0000-0000-0000-000000000015', 'Travel & Transportation',      'travel-transportation',       NULL, 15, true),
  ('c0000001-0000-0000-0000-000000000016', 'Legal & Financial',            'legal-financial',             NULL, 16, true),
  ('c0000001-0000-0000-0000-000000000017', 'Pet Services',                 'pet-services',                NULL, 17, true),
  ('c0000001-0000-0000-0000-000000000018', 'Agriculture & Sustainability', 'agriculture-sustainability',  NULL, 18, true),
  ('c0000001-0000-0000-0000-000000000019', 'Arts & Culture',               'arts-culture',                NULL, 19, true),
  ('c0000001-0000-0000-0000-000000000020', 'Books & Publishing',           'books-publishing',            NULL, 20, true),
  ('c0000001-0000-0000-0000-000000000021', 'Construction & Trades',        'construction-trades',         NULL, 21, true),
  ('c0000001-0000-0000-0000-000000000022', 'Retail & Gifts',               'retail-gifts',                NULL, 22, true),
  ('c0000001-0000-0000-0000-000000000023', 'Photography & Videography',    'photography-videography',     NULL, 23, true),
  ('c0000001-0000-0000-0000-000000000024', 'Social Media & Marketing',     'social-media-marketing',      NULL, 24, true),
  ('c0000001-0000-0000-0000-000000000025', 'Staffing & Workforce',         'staffing-workforce',          NULL, 25, true),
  ('c0000001-0000-0000-0000-000000000026', 'Creators & Influencers',       'creators-influencers',        NULL, 26, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Food & Dining (parent: c0000001-0000-0000-0000-000000000001)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0001-0000-0000-000000000001', 'Restaurants',              'restaurants',                'c0000001-0000-0000-0000-000000000001', 1, true),
  ('c0000002-0001-0000-0000-000000000002', 'Bakeries & Pastry Shops',  'bakeries-pastry-shops',      'c0000001-0000-0000-0000-000000000001', 2, true),
  ('c0000002-0001-0000-0000-000000000003', 'Cafes & Coffee',           'cafes-coffee',               'c0000001-0000-0000-0000-000000000001', 3, true),
  ('c0000002-0001-0000-0000-000000000004', 'Bars & Lounges',           'bars-lounges',               'c0000001-0000-0000-0000-000000000001', 4, true),
  ('c0000002-0001-0000-0000-000000000005', 'Catering & Bar Service',   'catering-events-food',       'c0000001-0000-0000-0000-000000000001', 5, true),
  ('c0000002-0001-0000-0000-000000000006', 'Meal Prep & Delivery',     'meal-prep-delivery',         'c0000001-0000-0000-0000-000000000001', 6, true),
  ('c0000002-0001-0000-0000-000000000007', 'Food Trucks',              'food-trucks',                'c0000001-0000-0000-0000-000000000001', 7, true),
  ('c0000002-0001-0000-0000-000000000008', 'Juice Bars & Smoothies',   'juice-bars-smoothies',       'c0000001-0000-0000-0000-000000000001', 8, true),
  ('c0000002-0001-0000-0000-000000000009', 'Grocery & Markets',        'grocery-markets',            'c0000001-0000-0000-0000-000000000001', 9, true),
  ('c0000002-0001-0000-0000-000000000010', 'Ice Cream & Desserts',     'ice-cream-desserts',         'c0000001-0000-0000-0000-000000000001', 10, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Beauty & Grooming (parent: c0000001-0000-0000-0000-000000000002)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0002-0000-0000-000000000001', 'Hair Salons',               'hair-salons',              'c0000001-0000-0000-0000-000000000002', 1, true),
  ('c0000002-0002-0000-0000-000000000002', 'Barber Shops & Men''s Grooming', 'barber-shops',             'c0000001-0000-0000-0000-000000000002', 2, true),
  ('c0000002-0002-0000-0000-000000000003', 'Nail Salons & Spas',        'nail-salons-spas',         'c0000001-0000-0000-0000-000000000002', 3, true),
  ('c0000002-0002-0000-0000-000000000004', 'Locs & Natural Hair',       'locs-natural-hair',        'c0000001-0000-0000-0000-000000000002', 4, true),
  ('c0000002-0002-0000-0000-000000000005', 'Braiding & Extensions',     'braiding-extensions',      'c0000001-0000-0000-0000-000000000002', 5, true),
  ('c0000002-0002-0000-0000-000000000006', 'Estheticians & Skincare',   'estheticians-skincare',    'c0000001-0000-0000-0000-000000000002', 6, true),
  ('c0000002-0002-0000-0000-000000000007', 'Makeup Artists',            'makeup-artists',           'c0000001-0000-0000-0000-000000000002', 7, true),
  ('c0000002-0002-0000-0000-000000000008', 'Men''s Grooming',           'mens-grooming',            'c0000001-0000-0000-0000-000000000002', 8, false), -- retired (313), merged into barber-shops
  ('c0000002-0002-0000-0000-000000000009', 'Beauty Supply & Products',  'beauty-supply',            'c0000001-0000-0000-0000-000000000002', 9, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Wellness & Health (parent: c0000001-0000-0000-0000-000000000003)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0003-0000-0000-000000000001', 'Fitness Studios',                  'fitness-studios',                  'c0000001-0000-0000-0000-000000000003', 1, true),
  ('c0000002-0003-0000-0000-000000000002', 'Personal Trainers',                'personal-trainers',                'c0000001-0000-0000-0000-000000000003', 2, true),
  ('c0000002-0003-0000-0000-000000000003', 'Yoga & Pilates',                   'yoga-pilates',                     'c0000001-0000-0000-0000-000000000003', 3, true),
  ('c0000002-0003-0000-0000-000000000004', 'Mental Health, Therapy & Counseling', 'mental-health-therapy',            'c0000001-0000-0000-0000-000000000003', 4, true),
  ('c0000002-0003-0000-0000-000000000005', 'Massage Therapy',                  'massage-therapy',                  'c0000001-0000-0000-0000-000000000003', 5, true),
  ('c0000002-0003-0000-0000-000000000006', 'Nutritionists & Dietitians',       'nutritionists-dietitians',         'c0000001-0000-0000-0000-000000000003', 6, true),
  ('c0000002-0003-0000-0000-000000000007', 'Holistic & Integrative Health',    'holistic-integrative-health',      'c0000001-0000-0000-0000-000000000003', 7, true),
  ('c0000002-0003-0000-0000-000000000008', 'Chiropractic & Physical Therapy',  'chiropractic-physical-therapy',    'c0000001-0000-0000-0000-000000000003', 8, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Fashion & Apparel (parent: c0000001-0000-0000-0000-000000000004)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0004-0000-0000-000000000001', 'Clothing Boutiques',         'clothing-boutiques',          'c0000001-0000-0000-0000-000000000004', 1, true),
  ('c0000002-0004-0000-0000-000000000002', 'Shoe Stores',                'shoe-stores',                 'c0000001-0000-0000-0000-000000000004', 2, true),
  ('c0000002-0004-0000-0000-000000000003', 'Accessories & Jewelry',      'accessories-jewelry',         'c0000001-0000-0000-0000-000000000004', 3, true),
  ('c0000002-0004-0000-0000-000000000004', 'Bridal & Formal Wear',       'formal-occasion-wear',        'c0000001-0000-0000-0000-000000000004', 4, true),
  ('c0000002-0004-0000-0000-000000000005', 'Streetwear & Urban Fashion', 'streetwear-urban-fashion',    'c0000001-0000-0000-0000-000000000004', 5, true),
  ('c0000002-0004-0000-0000-000000000006', 'Swimwear & Activewear',      'swimwear-activewear',         'c0000001-0000-0000-0000-000000000004', 6, true),
  ('c0000002-0004-0000-0000-000000000007', 'Tailoring & Alterations',    'tailoring-alterations',       'c0000001-0000-0000-0000-000000000004', 7, true),
  ('c0000002-0004-0000-0000-000000000008', 'Secondhand & Vintage',       'secondhand-vintage',          'c0000001-0000-0000-0000-000000000004', 8, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Professional Services (parent: c0000001-0000-0000-0000-000000000005)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0005-0000-0000-000000000004', 'Business Consulting',             'business-consulting',          'c0000001-0000-0000-0000-000000000005', 4, true),
  ('c0000002-0005-0000-0000-000000000006', 'Notary & Document Services',      'notary-document-services',     'c0000001-0000-0000-0000-000000000005', 6, true),
  ('c0000002-0005-0000-0000-000000000008', 'Real Estate',                     'real-estate',                  'c0000001-0000-0000-0000-000000000005', 8, true),
  ('c0000002-0005-0000-0000-000000000010', 'Architects & Engineers',          'architects-engineers',         'c0000001-0000-0000-0000-000000000005', 10, true), -- ticket 511
  ('c0000002-0005-0000-0000-000000000011', 'Business Supplies & Wholesale',   'business-supplies-wholesale',  'c0000001-0000-0000-0000-000000000005', 11, true) -- ticket 511
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Creative & Media (parent: c0000001-0000-0000-0000-000000000006)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0006-0000-0000-000000000003', 'Graphic Design',           'graphic-design',           'c0000001-0000-0000-0000-000000000006', 3, true),
  ('c0000002-0006-0000-0000-000000000004', 'Music & Recording',        'music-recording',          'c0000001-0000-0000-0000-000000000006', 4, true),
  ('c0000002-0006-0000-0000-000000000005', 'Visual Art & Illustration','visual-art-illustration',  'c0000001-0000-0000-0000-000000000006', 5, true),
  ('c0000002-0006-0000-0000-000000000006', 'Content Creation',         'content-creation',         'c0000001-0000-0000-0000-000000000006', 6, false), -- retired (313), merged into content-creation-reels
  ('c0000002-0006-0000-0000-000000000007', 'Branding & Marketing',     'branding-marketing',       'c0000001-0000-0000-0000-000000000006', 7, false), -- retired (313), merged into brand-strategy
  ('c0000002-0006-0000-0000-000000000008', 'Web & App Design',         'web-app-design',           'c0000001-0000-0000-0000-000000000006', 8, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Home & Living (parent: c0000001-0000-0000-0000-000000000007)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0007-0000-0000-000000000001', 'Interior Design',              'interior-design',              'c0000001-0000-0000-0000-000000000007', 1, true),
  ('c0000002-0007-0000-0000-000000000002', 'Furniture & Decor',            'furniture-decor',              'c0000001-0000-0000-0000-000000000007', 2, true),
  ('c0000002-0007-0000-0000-000000000003', 'Cleaning Services',            'cleaning-services',            'c0000001-0000-0000-0000-000000000007', 3, true),
  ('c0000002-0007-0000-0000-000000000004', 'Moving & Storage',             'moving-storage',               'c0000001-0000-0000-0000-000000000007', 4, true),
  ('c0000002-0007-0000-0000-000000000005', 'Landscaping & Outdoor',        'landscaping-outdoor',          'c0000001-0000-0000-0000-000000000007', 5, true),
  ('c0000002-0007-0000-0000-000000000006', 'Home Repair & Renovation',     'home-repair-renovation',       'c0000001-0000-0000-0000-000000000007', 6, true),
  ('c0000002-0007-0000-0000-000000000007', 'Organizing & Staging',         'organizing-staging',           'c0000001-0000-0000-0000-000000000007', 7, true),
  ('c0000002-0007-0000-0000-000000000008', 'Smart Home Installation',      'smart-home-installation',      'c0000001-0000-0000-0000-000000000007', 8, true),
  -- Laundry & Dry Cleaning (ticket 294, migration 20261208000000).
  ('c0000002-0007-0000-0000-000000000009', 'Laundry & Dry Cleaning',       'laundry-dry-cleaning',         'c0000001-0000-0000-0000-000000000007', 9, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Event Services & Entertainment (parent: c0000001-0000-0000-0000-000000000008)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0008-0000-0000-000000000001', 'Event Planning',            'event-planning',           'c0000001-0000-0000-0000-000000000008', 1, true),
  ('c0000002-0008-0000-0000-000000000002', 'DJs & Live Music',          'djs-live-music',           'c0000001-0000-0000-0000-000000000008', 2, true),
  ('c0000002-0008-0000-0000-000000000003', 'Photo & Video Booths',      'photo-video-booths',       'c0000001-0000-0000-0000-000000000008', 3, true),
  ('c0000002-0008-0000-0000-000000000004', 'Catering & Bar Service',    'catering-bar-service',     'c0000001-0000-0000-0000-000000000008', 4, false), -- retired (313), merged into catering-events-food
  ('c0000002-0008-0000-0000-000000000005', 'Venue Rental',              'venue-rental',             'c0000001-0000-0000-0000-000000000008', 5, true),
  ('c0000002-0008-0000-0000-000000000006', 'Party Supplies & Rentals',  'party-supplies-rentals',   'c0000001-0000-0000-0000-000000000008', 6, true),
  ('c0000002-0008-0000-0000-000000000007', 'Florists & Balloon Design', 'balloon-floral-design',    'c0000001-0000-0000-0000-000000000008', 7, true),
  ('c0000002-0008-0000-0000-000000000008', 'Entertainment Booking',     'entertainment-booking',    'c0000001-0000-0000-0000-000000000008', 8, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Education & Tutoring (parent: c0000001-0000-0000-0000-000000000009)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0009-0000-0000-000000000001', 'Academic Tutoring',            'academic-tutoring',          'c0000001-0000-0000-0000-000000000009', 1, true),
  ('c0000002-0009-0000-0000-000000000002', 'Test Preparation',             'test-preparation',           'c0000001-0000-0000-0000-000000000009', 2, true),
  ('c0000002-0009-0000-0000-000000000003', 'Early Childhood Education',    'early-childhood-education',  'c0000001-0000-0000-0000-000000000009', 3, false), -- retired (313), merged into childcare-centers
  ('c0000002-0009-0000-0000-000000000004', 'After-School & Youth Programs', 'after-school-programs',      'c0000001-0000-0000-0000-000000000009', 4, true),
  ('c0000002-0009-0000-0000-000000000005', 'College Prep & Counseling',    'college-prep-counseling',    'c0000001-0000-0000-0000-000000000009', 5, true),
  ('c0000002-0009-0000-0000-000000000006', 'Music Lessons',                'music-lessons',              'c0000001-0000-0000-0000-000000000009', 6, true),
  ('c0000002-0009-0000-0000-000000000007', 'Art Classes & Workshops',      'art-classes',                'c0000001-0000-0000-0000-000000000009', 7, true),
  ('c0000002-0009-0000-0000-000000000008', 'STEM & Technology Education',  'stem-technology-education',  'c0000001-0000-0000-0000-000000000009', 8, true),
  ('c0000002-0009-0000-0000-000000000009', 'Cooking Classes',              'cooking-classes',            'c0000001-0000-0000-0000-000000000009', 9, true),
  ('c0000002-0009-0000-0000-000000000010', 'Colleges & Universities',      'colleges-universities',      'c0000001-0000-0000-0000-000000000009', 10, true) -- ticket 508
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Automotive (parent: c0000001-0000-0000-0000-000000000010)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0010-0000-0000-000000000001', 'Auto Repair & Mechanics', 'auto-repair-mechanics',    'c0000001-0000-0000-0000-000000000010', 1, true),
  ('c0000002-0010-0000-0000-000000000002', 'Car Detailing',           'car-detailing',            'c0000001-0000-0000-0000-000000000010', 2, true),
  ('c0000002-0010-0000-0000-000000000003', 'Towing & Roadside',       'towing-roadside',          'c0000001-0000-0000-0000-000000000010', 3, true),
  ('c0000002-0010-0000-0000-000000000004', 'Car Rental',              'car-rental',               'c0000001-0000-0000-0000-000000000010', 4, true),
  ('c0000002-0010-0000-0000-000000000005', 'Tire & Wheel Services',   'tire-wheel-services',      'c0000001-0000-0000-0000-000000000010', 5, true),
  ('c0000002-0010-0000-0000-000000000006', 'Auto Body & Paint',       'auto-body-paint',          'c0000001-0000-0000-0000-000000000010', 6, true),
  ('c0000002-0010-0000-0000-000000000007', 'Mobile Mechanic',         'mobile-mechanic',          'c0000001-0000-0000-0000-000000000010', 7, false), -- retired (313), merged into auto-repair-mechanics
  ('c0000002-0010-0000-0000-000000000008', 'Car Dealers',             'car-dealers',              'c0000001-0000-0000-0000-000000000010', 8, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Childcare & Family (parent: c0000001-0000-0000-0000-000000000011)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0011-0000-0000-000000000001', 'Childcare & Preschools',          'childcare-centers',               'c0000001-0000-0000-0000-000000000011', 1, true),
  ('c0000002-0011-0000-0000-000000000002', 'Nannies & Au Pairs',              'nannies-au-pairs',                'c0000001-0000-0000-0000-000000000011', 2, true),
  ('c0000002-0011-0000-0000-000000000003', 'Family Counseling',               'family-counseling',               'c0000001-0000-0000-0000-000000000011', 3, false), -- retired (313), merged into mental-health-therapy
  ('c0000002-0011-0000-0000-000000000005', 'Tutoring & Educational Support',  'tutoring-educational-support',    'c0000001-0000-0000-0000-000000000011', 5, false), -- retired (313), merged into academic-tutoring
  ('c0000002-0011-0000-0000-000000000006', 'Youth Sports & Activities',       'youth-sports-activities',         'c0000001-0000-0000-0000-000000000011', 6, true),
  ('c0000002-0011-0000-0000-000000000007', 'Family Photography',              'family-photography',              'c0000001-0000-0000-0000-000000000011', 7, false) -- retired (313), merged into portrait-photography
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Spiritual & Community (parent: c0000001-0000-0000-0000-000000000012)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0012-0000-0000-000000000001', 'Churches & Places of Worship',          'churches-places-of-worship',     'c0000001-0000-0000-0000-000000000012', 1, true),
  ('c0000002-0012-0000-0000-000000000002', 'Non-Profits & Community Organizations', 'nonprofits-community-orgs',       'c0000001-0000-0000-0000-000000000012', 2, true),
  ('c0000002-0012-0000-0000-000000000003', 'Youth Programs',                        'youth-programs',                  'c0000001-0000-0000-0000-000000000012', 3, false), -- retired (313), merged into after-school-programs
  ('c0000002-0012-0000-0000-000000000004', 'Mentorship Programs',                   'mentorship-programs',             'c0000001-0000-0000-0000-000000000012', 4, true),
  ('c0000002-0012-0000-0000-000000000006', 'Support Groups & Recovery',             'support-groups-recovery',         'c0000001-0000-0000-0000-000000000012', 6, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Technology (parent: c0000001-0000-0000-0000-000000000013)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0013-0000-0000-000000000001', 'IT Support & Managed Services',  'it-support-managed-services',  'c0000001-0000-0000-0000-000000000013', 1, true),
  ('c0000002-0013-0000-0000-000000000002', 'Software & App Development',     'software-development',         'c0000001-0000-0000-0000-000000000013', 2, true),
  ('c0000002-0013-0000-0000-000000000003', 'Cybersecurity',                  'cybersecurity',                'c0000001-0000-0000-0000-000000000013', 3, true),
  ('c0000002-0013-0000-0000-000000000004', 'Data & Analytics',               'data-analytics',               'c0000001-0000-0000-0000-000000000013', 4, true),
  ('c0000002-0013-0000-0000-000000000005', 'Tech Consulting',                'tech-consulting',              'c0000001-0000-0000-0000-000000000013', 5, true),
  ('c0000002-0013-0000-0000-000000000006', 'E-Commerce Solutions',           'ecommerce-solutions',          'c0000001-0000-0000-0000-000000000013', 6, true),
  ('c0000002-0013-0000-0000-000000000007', 'App & Mobile Development',       'app-mobile-development',       'c0000001-0000-0000-0000-000000000013', 7, false) -- retired (313), merged into software-development
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Healthcare (parent: c0000001-0000-0000-0000-000000000014)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0014-0000-0000-000000000001', 'Primary Care Physicians',    'primary-care-physicians',    'c0000001-0000-0000-0000-000000000014', 1, true),
  ('c0000002-0014-0000-0000-000000000002', 'Dentists',                   'dentists',                   'c0000001-0000-0000-0000-000000000014', 2, true),
  ('c0000002-0014-0000-0000-000000000003', 'Vision & Optometry',         'vision-optometry',           'c0000001-0000-0000-0000-000000000014', 3, true),
  ('c0000002-0014-0000-0000-000000000004', 'Urgent Care',                'urgent-care',                'c0000001-0000-0000-0000-000000000014', 4, true),
  ('c0000002-0014-0000-0000-000000000005', 'Mental & Behavioral Health', 'mental-behavioral-health',   'c0000001-0000-0000-0000-000000000014', 5, false), -- retired (313), merged into mental-health-therapy
  ('c0000002-0014-0000-0000-000000000006', 'Specialty Medicine',         'specialty-medicine',         'c0000001-0000-0000-0000-000000000014', 6, true),
  ('c0000002-0014-0000-0000-000000000007', 'Telehealth Services',        'telehealth-services',        'c0000001-0000-0000-0000-000000000014', 7, true),
  ('c0000002-0014-0000-0000-000000000008', 'Pharmacies',                 'pharmacies',                 'c0000001-0000-0000-0000-000000000014', 8, true),
  -- Moved here by ticket 313 (id kept).
  ('c0000002-0011-0000-0000-000000000004', 'Pediatric Healthcare', 'pediatric-healthcare', 'c0000001-0000-0000-0000-000000000014', 9, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Travel & Transportation (parent: c0000001-0000-0000-0000-000000000015)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0015-0000-0000-000000000001', 'Travel Agencies',              'travel-agencies',              'c0000001-0000-0000-0000-000000000015', 1, true),
  ('c0000002-0015-0000-0000-000000000002', 'Car Services & Black Cars',    'car-services-black-cars',      'c0000001-0000-0000-0000-000000000015', 2, true),
  ('c0000002-0015-0000-0000-000000000003', 'Shuttle & Airport Transport',  'shuttle-airport-transport',    'c0000001-0000-0000-0000-000000000015', 3, true),
  ('c0000002-0015-0000-0000-000000000004', 'Delivery Services',            'delivery-services',            'c0000001-0000-0000-0000-000000000015', 4, true),
  ('c0000002-0015-0000-0000-000000000005', 'Freight & Logistics',          'freight-logistics',            'c0000001-0000-0000-0000-000000000015', 5, true),
  ('c0000002-0015-0000-0000-000000000006', 'Hotels & Stays',               'hotels-stays',                 'c0000001-0000-0000-0000-000000000015', 6, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Legal & Financial (parent: c0000001-0000-0000-0000-000000000016)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0016-0000-0000-000000000001', 'Estate Planning',                     'estate-planning',                    'c0000001-0000-0000-0000-000000000016', 1, true),
  ('c0000002-0016-0000-0000-000000000002', 'Business Formation & Incorporation',  'business-formation-incorporation',    'c0000001-0000-0000-0000-000000000016', 2, true),
  ('c0000002-0016-0000-0000-000000000003', 'Tax Services',                        'tax-services',                       'c0000001-0000-0000-0000-000000000016', 3, false), -- retired (313), merged into accounting-tax-preparation
  ('c0000002-0016-0000-0000-000000000004', 'Credit Repair & Financial Coaching',  'credit-repair-financial-coaching',    'c0000001-0000-0000-0000-000000000016', 4, true),
  ('c0000002-0016-0000-0000-000000000005', 'Mortgage & Lending',                  'mortgage-lending',                   'c0000001-0000-0000-0000-000000000016', 5, true),
  ('c0000002-0016-0000-0000-000000000006', 'Banks & Credit Unions',               'banks-credit-unions',                'c0000001-0000-0000-0000-000000000016', 6, true),
  -- Moved here by ticket 313 (id kept).
  ('c0000002-0005-0000-0000-000000000001', 'Law & Legal Services', 'law-legal-services', 'c0000001-0000-0000-0000-000000000016', 7, true),
  ('c0000002-0005-0000-0000-000000000002', 'Accounting & Tax Services', 'accounting-tax-preparation', 'c0000001-0000-0000-0000-000000000016', 8, true),
  ('c0000002-0005-0000-0000-000000000003', 'Financial Planning & Wealth', 'financial-planning-wealth', 'c0000001-0000-0000-0000-000000000016', 9, true),
  ('c0000002-0005-0000-0000-000000000007', 'Insurance', 'insurance', 'c0000001-0000-0000-0000-000000000016', 10, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Pet Services (parent: c0000001-0000-0000-0000-000000000017)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0017-0000-0000-000000000001', 'Dog Walking & Pet Sitting',  'dog-walking-pet-sitting',  'c0000001-0000-0000-0000-000000000017', 1, true),
  ('c0000002-0017-0000-0000-000000000002', 'Pet Grooming',               'pet-grooming',             'c0000001-0000-0000-0000-000000000017', 2, true),
  ('c0000002-0017-0000-0000-000000000003', 'Veterinary Care',            'veterinary-care',          'c0000001-0000-0000-0000-000000000017', 3, true),
  ('c0000002-0017-0000-0000-000000000004', 'Pet Training',               'pet-training',             'c0000001-0000-0000-0000-000000000017', 4, true),
  ('c0000002-0017-0000-0000-000000000005', 'Pet Supplies & Accessories', 'pet-supplies-accessories', 'c0000001-0000-0000-0000-000000000017', 5, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Agriculture & Sustainability (parent: c0000001-0000-0000-0000-000000000018)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0018-0000-0000-000000000001', 'Urban Farming & Community Gardens', 'urban-farming-community-gardens',  'c0000001-0000-0000-0000-000000000018', 1, true),
  ('c0000002-0018-0000-0000-000000000002', 'Organic & Natural Products',        'organic-natural-products',         'c0000001-0000-0000-0000-000000000018', 2, false), -- retired (313), merged into health-wellness-products
  ('c0000002-0018-0000-0000-000000000003', 'Eco-Friendly Services',             'eco-friendly-services',            'c0000001-0000-0000-0000-000000000018', 3, true),
  ('c0000002-0018-0000-0000-000000000004', 'Composting & Recycling',            'composting-recycling',             'c0000001-0000-0000-0000-000000000018', 4, true),
  ('c0000002-0018-0000-0000-000000000005', 'Plant Shops & Nurseries',           'plant-shops-nurseries',            'c0000001-0000-0000-0000-000000000018', 5, true),
  ('c0000002-0018-0000-0000-000000000006', 'Farms & Farm Stands',               'farms-farm-stands',                'c0000001-0000-0000-0000-000000000018', 6, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Arts & Culture (parent: c0000001-0000-0000-0000-000000000019)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0019-0000-0000-000000000001', 'Museums & Galleries',            'museums-galleries',          'c0000001-0000-0000-0000-000000000019', 1, true),
  ('c0000002-0019-0000-0000-000000000002', 'Theater & Performing Arts',      'theater-performing-arts',    'c0000001-0000-0000-0000-000000000019', 2, true),
  ('c0000002-0019-0000-0000-000000000003', 'Poetry & Spoken Word',           'poetry-spoken-word',         'c0000001-0000-0000-0000-000000000019', 3, true),
  ('c0000002-0019-0000-0000-000000000004', 'Cultural Events & Festivals',    'cultural-events-festivals',  'c0000001-0000-0000-0000-000000000019', 4, true),
  ('c0000002-0019-0000-0000-000000000005', 'Art Instruction & Workshops',    'art-instruction-workshops',  'c0000001-0000-0000-0000-000000000019', 5, false), -- retired (313), merged into art-classes
  -- Moved here by ticket 313 (id kept).
  ('c0000002-0012-0000-0000-000000000005', 'Cultural Organizations', 'cultural-organizations', 'c0000001-0000-0000-0000-000000000019', 6, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Books & Publishing (parent: c0000001-0000-0000-0000-000000000020)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0020-0000-0000-000000000001', 'Bookstores',                  'bookstores',                 'c0000001-0000-0000-0000-000000000020', 1, true),
  ('c0000002-0020-0000-0000-000000000002', 'Independent Publishers',      'independent-publishers',     'c0000001-0000-0000-0000-000000000020', 2, true),
  ('c0000002-0020-0000-0000-000000000003', 'Authors & Writers',           'authors-writers',            'c0000001-0000-0000-0000-000000000020', 3, true),
  ('c0000002-0020-0000-0000-000000000004', 'Book Clubs & Literary Events','book-clubs-literary-events', 'c0000001-0000-0000-0000-000000000020', 4, true),
  ('c0000002-0020-0000-0000-000000000005', 'Self-Publishing Services',    'self-publishing-services',   'c0000001-0000-0000-0000-000000000020', 5, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Construction & Trades (parent: c0000001-0000-0000-0000-000000000021)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0021-0000-0000-000000000001', 'General Contractors',       'general-contractors',      'c0000001-0000-0000-0000-000000000021', 1, true),
  ('c0000002-0021-0000-0000-000000000002', 'Electricians',              'electricians',             'c0000001-0000-0000-0000-000000000021', 2, true),
  ('c0000002-0021-0000-0000-000000000003', 'Plumbing',                  'plumbing',                 'c0000001-0000-0000-0000-000000000021', 3, true),
  ('c0000002-0021-0000-0000-000000000004', 'HVAC',                      'hvac',                     'c0000001-0000-0000-0000-000000000021', 4, true),
  ('c0000002-0021-0000-0000-000000000005', 'Carpentry & Woodworking',   'carpentry-woodworking',    'c0000001-0000-0000-0000-000000000021', 5, true),
  ('c0000002-0021-0000-0000-000000000006', 'Flooring & Tile',           'flooring-tile',            'c0000001-0000-0000-0000-000000000021', 6, true),
  ('c0000002-0021-0000-0000-000000000007', 'Painting & Finishing',      'painting-finishing',       'c0000001-0000-0000-0000-000000000021', 7, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Retail & Gifts (parent: c0000001-0000-0000-0000-000000000022)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0022-0000-0000-000000000001', 'Gift Shops',                  'gift-shops',                 'c0000001-0000-0000-0000-000000000022', 1, true),
  ('c0000002-0022-0000-0000-000000000002', 'Candles & Home Fragrance',    'candles-home-fragrance',     'c0000001-0000-0000-0000-000000000022', 2, true),
  ('c0000002-0022-0000-0000-000000000003', 'Handmade & Artisan Goods',    'handmade-artisan-goods',     'c0000001-0000-0000-0000-000000000022', 3, true),
  ('c0000002-0022-0000-0000-000000000004', 'Cultural & Heritage Products','cultural-heritage-products', 'c0000001-0000-0000-0000-000000000022', 4, true),
  ('c0000002-0022-0000-0000-000000000005', 'Books & Media',               'books-media-retail',         'c0000001-0000-0000-0000-000000000022', 5, false), -- retired (313), merged into bookstores
  ('c0000002-0022-0000-0000-000000000006', 'Natural & Wellness Products', 'health-wellness-products',   'c0000001-0000-0000-0000-000000000022', 6, true),
  ('c0000002-0022-0000-0000-000000000007', 'Bike Shops',                  'bike-shops',                 'c0000001-0000-0000-0000-000000000022', 7, true),
  ('c0000002-0022-0000-0000-000000000008', 'Bath & Body',                 'bath-body',                  'c0000001-0000-0000-0000-000000000022', 8, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Photography & Videography (parent: c0000001-0000-0000-0000-000000000023)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0023-0000-0000-000000000001', 'Portrait & Family Photography', 'portrait-photography',          'c0000001-0000-0000-0000-000000000023', 1, true),
  ('c0000002-0023-0000-0000-000000000002', 'Wedding Photography',          'wedding-photography',           'c0000001-0000-0000-0000-000000000023', 2, true),
  ('c0000002-0023-0000-0000-000000000003', 'Event Photography',            'event-photography',             'c0000001-0000-0000-0000-000000000023', 3, true),
  ('c0000002-0023-0000-0000-000000000004', 'Commercial Photography',       'commercial-photography',        'c0000001-0000-0000-0000-000000000023', 4, true),
  ('c0000002-0023-0000-0000-000000000005', 'Real Estate Photography',      'real-estate-photography',       'c0000001-0000-0000-0000-000000000023', 5, true),
  ('c0000002-0023-0000-0000-000000000006', 'Content Creation & Reels',     'content-creation-reels',        'c0000001-0000-0000-0000-000000000023', 6, true),
  -- Moved here by ticket 313 (id kept).
  ('c0000002-0006-0000-0000-000000000001', 'General Photography', 'photography', 'c0000001-0000-0000-0000-000000000023', 7, true),
  ('c0000002-0006-0000-0000-000000000002', 'Videography & Film', 'videography-film', 'c0000001-0000-0000-0000-000000000023', 8, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Social Media & Marketing (parent: c0000001-0000-0000-0000-000000000024)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0024-0000-0000-000000000001', 'Social Media Management',  'social-media-management',  'c0000001-0000-0000-0000-000000000024', 1, true),
  ('c0000002-0024-0000-0000-000000000002', 'Influencer Marketing',     'influencer-marketing',     'c0000001-0000-0000-0000-000000000024', 2, true),
  ('c0000002-0024-0000-0000-000000000003', 'Email Marketing',          'email-marketing',          'c0000001-0000-0000-0000-000000000024', 3, true),
  ('c0000002-0024-0000-0000-000000000004', 'SEO & Digital Advertising','seo-digital-advertising',  'c0000001-0000-0000-0000-000000000024', 4, true),
  ('c0000002-0024-0000-0000-000000000005', 'PR & Communications',      'pr-communications',        'c0000001-0000-0000-0000-000000000024', 5, true),
  ('c0000002-0024-0000-0000-000000000006', 'Branding & Brand Strategy', 'brand-strategy',           'c0000001-0000-0000-0000-000000000024', 6, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Staffing & Workforce (parent: c0000001-0000-0000-0000-000000000025)
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0025-0000-0000-000000000001', 'Temp & Contract Staffing',       'temp-contract-staffing',       'c0000001-0000-0000-0000-000000000025', 1, true),
  ('c0000002-0025-0000-0000-000000000002', 'Executive Search',               'executive-search',             'c0000001-0000-0000-0000-000000000025', 2, true),
  ('c0000002-0025-0000-0000-000000000003', 'Career & Resume Coaching',       'career-coaching',              'c0000001-0000-0000-0000-000000000025', 3, true),
  ('c0000002-0025-0000-0000-000000000004', 'Resume & Interview Coaching',    'resume-interview-coaching',    'c0000001-0000-0000-0000-000000000025', 4, false), -- retired (313), merged into career-coaching
  ('c0000002-0025-0000-0000-000000000005', 'Workforce Development',          'workforce-development',        'c0000001-0000-0000-0000-000000000025', 5, true),
  -- Moved here by ticket 313 (id kept).
  ('c0000002-0005-0000-0000-000000000005', 'HR & Staffing', 'hr-staffing', 'c0000001-0000-0000-0000-000000000025', 6, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- SUBCATEGORIES — Creators & Influencers (parent: c0000001-0000-0000-0000-000000000026)
-- Formats only. Niche is a filter (attribute group creator-niche), not a
-- category. Mirrors migration 20261008010000_creator_entity.sql.
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active) VALUES
  ('c0000002-0026-0000-0000-000000000001', 'Influencers',           'influencers',         'c0000001-0000-0000-0000-000000000026', 1, true),
  ('c0000002-0026-0000-0000-000000000002', 'Video Creators',        'video-creators',      'c0000001-0000-0000-0000-000000000026', 2, true),
  ('c0000002-0026-0000-0000-000000000003', 'Podcasters',            'podcasters',          'c0000001-0000-0000-0000-000000000026', 3, true),
  ('c0000002-0026-0000-0000-000000000004', 'Streamers',             'streamers',           'c0000001-0000-0000-0000-000000000026', 4, true),
  ('c0000002-0026-0000-0000-000000000005', 'Writers & Newsletters', 'writers-newsletters', 'c0000001-0000-0000-0000-000000000026', 5, true)
ON CONFLICT (slug) DO NOTHING;


-- ---------------------------------------------------------------------------
-- NEW SUBCATEGORIES — ticket 313 (migration 20261213000000_category_reshape)
-- Kept apart from the sections above because these rows carry a description.
-- ---------------------------------------------------------------------------
INSERT INTO categories (id, name, slug, parent_id, display_order, is_active, description) VALUES
  ('c0000002-0001-0000-0000-000000000011', 'Wine, Beer & Spirits',              'wine-beer-spirits',       'c0000001-0000-0000-0000-000000000001', 11, true, 'Wine shops, breweries, distilleries and liquor stores.'),
  ('c0000002-0002-0000-0000-000000000010', 'Lash & Brow',                       'lash-brow',               'c0000001-0000-0000-0000-000000000002', 10, true, 'Lash extensions and lifts, brow shaping and microblading.'),
  ('c0000002-0002-0000-0000-000000000011', 'Tattoo & Piercing',                 'tattoo-piercing',         'c0000001-0000-0000-0000-000000000002', 11, true, 'Tattoo artists and studios, and body piercing.'),
  ('c0000002-0003-0000-0000-000000000009', 'Dance Studios',                     'dance-studios',           'c0000001-0000-0000-0000-000000000003', 9,  true, 'Dance classes and studios for every age and style.'),
  ('c0000002-0003-0000-0000-000000000010', 'Martial Arts & Boxing',             'martial-arts-boxing',     'c0000001-0000-0000-0000-000000000003', 10, true, 'Martial arts, boxing and self-defense gyms.'),
  ('c0000002-0014-0000-0000-000000000009', 'Doulas & Midwives',                 'doulas-midwives',         'c0000001-0000-0000-0000-000000000014', 10, true, 'Birth and postpartum doulas, midwives and lactation support.'),
  ('c0000002-0014-0000-0000-000000000010', 'Home Health & Senior Care',         'home-health-senior-care', 'c0000001-0000-0000-0000-000000000014', 11, true, 'In-home care, home health aides and senior care.'),
  ('c0000002-0012-0000-0000-000000000007', 'Funeral Homes & Memorial Services', 'funeral-homes-memorial',  'c0000001-0000-0000-0000-000000000012', 7,  true, 'Funeral homes, memorial services and cremation.'),
  ('c0000002-0021-0000-0000-000000000008', 'Roofing',                           'roofing',                 'c0000001-0000-0000-0000-000000000021', 8,  true, 'Roof repair and replacement, and gutters.'),
  ('c0000002-0021-0000-0000-000000000009', 'Pest Control',                      'pest-control',            'c0000001-0000-0000-0000-000000000021', 9,  true, 'Pest control, extermination and wildlife removal.'),
  ('c0000002-0021-0000-0000-000000000010', 'Locksmith & Security',              'locksmith-security',      'c0000001-0000-0000-0000-000000000021', 10, true, 'Locksmiths, security systems and cameras.'),
  ('c0000002-0005-0000-0000-000000000009', 'Coworking & Office Space',          'coworking-office-space',  'c0000001-0000-0000-0000-000000000005', 9,  true, 'Coworking spaces, shared offices and meeting rooms.'),
  ('c0000002-0006-0000-0000-000000000009', 'News & Media Outlets',              'news-media-outlets',      'c0000001-0000-0000-0000-000000000006', 9,  true, 'Newspapers, magazines, radio and online news.'),
  ('c0000002-0006-0000-0000-000000000010', 'Printing & Signage',                'printing-signage',        'c0000001-0000-0000-0000-000000000006', 10, true, 'Printing, signs, banners and custom prints.'),
  -- Ticket 326 (migration 20261219000000_creator_crafts): on the Creators tab.
  ('c0000002-0006-0000-0000-000000000011', 'Musicians & Singers',               'musicians-singers',       'c0000001-0000-0000-0000-000000000006', 11, true, 'Singers, rappers, bands and musicians to book or follow.'),
  ('c0000002-0006-0000-0000-000000000012', 'Dancers & Choreographers',          'dancers-choreographers',  'c0000001-0000-0000-0000-000000000006', 12, true, 'Dancers and choreographers for shows, videos and events.')
ON CONFLICT (slug) DO NOTHING;


-- =============================================================================
-- SECTION 4: PLANS
-- Four tier records: free, starter, growth, premium (see monetization-spec.md).
-- Stripe price ID fields use placeholder strings at MVP.
-- REPLACE stripe_price_id_monthly and stripe_price_id_yearly before V1 launch.
-- =============================================================================

-- plan_key MUST be set: the checkout route and upgrade page both filter plans
-- by plan_key. Without it the paid flow is dead (checkout 422 / "Coming Soon").
-- Prices: $0 / $19 / $49 / $99 monthly; $182 / $470 / $950 annual (~20% off).
-- Stripe price IDs stay as placeholders here — set them with
-- `pnpm stripe:sync-price-ids` after `pnpm stripe:setup-products`.
INSERT INTO plans (name, plan_key, price_monthly, price_yearly, features, stripe_price_id_monthly, stripe_price_id_yearly, is_active, display_order)
VALUES
  (
    'free',
    'free',
    0.00,
    0.00,
    '["basic_listing","contact_info","1_photo","category_listing","city_listing"]'::jsonb,
    NULL,
    NULL,
    true,
    0
  ),
  (
    'starter',
    'starter',
    19.00,
    182.00,
    '["everything_in_free","verified_badge","priority_search_placement","owner_analytics_dashboard","10_photos","respond_to_reviews","remove_powered_by_badge"]'::jsonb,
    'price_STARTER_MONTHLY_PLACEHOLDER',
    'price_STARTER_YEARLY_PLACEHOLDER',
    true,
    1
  ),
  (
    'growth',
    'growth',
    49.00,
    470.00,
    '["everything_in_starter","20_photos","editorial_eligibility","marketplace_category_spotlight","priority_support"]'::jsonb,
    'price_GROWTH_MONTHLY_PLACEHOLDER',
    'price_GROWTH_YEARLY_PLACEHOLDER',
    true,
    2
  ),
  (
    'premium',
    'premium',
    99.00,
    950.00,
    '["everything_in_growth","unlimited_photos","sponsored_spotlight_credit","dedicated_support","early_access"]'::jsonb,
    'price_PREMIUM_MONTHLY_PLACEHOLDER',
    'price_PREMIUM_YEARLY_PLACEHOLDER',
    true,
    3
  )
ON CONFLICT (name) DO NOTHING;


-- =============================================================================
-- SECTION 5: ATTRIBUTE GROUPS (faceted filter sections)
-- Fixed UUIDs so the backfill (seeds/003) and any future migration can
-- reference values by id. input_type 'checkbox' = multi-select facet.
-- applies_to '{}' = applies to all entity types.
-- =============================================================================
INSERT INTO attribute_groups (id, name, slug, description, input_type, applies_to, display_order, is_filterable, is_active) VALUES
  ('a1000000-0000-0000-0000-000000000001', 'Identity & Ownership', 'identity-ownership', 'How this business identifies its ownership.', 'checkbox', '{}',                1, true, true),
  ('a1000000-0000-0000-0000-000000000002', 'Service Options',      'service-options',    'How customers can buy or be served.',         'checkbox', '{}',                2, true, true),
  ('a1000000-0000-0000-0000-000000000003', 'Accessibility',        'accessibility',      'Accessibility features at this business.',    'checkbox', '{}',                3, true, true),
  ('a1000000-0000-0000-0000-000000000004', 'Payment',              'payment',            'Accepted payment methods.',                   'checkbox', '{}',                4, true, true),
  ('a1000000-0000-0000-0000-000000000005', 'Amenities',            'amenities',          'On-site amenities.',                          'checkbox', '{}',                5, true, true),
  ('a1000000-0000-0000-0000-000000000006', 'Dietary',              'dietary',            'Dietary options offered.',                    'checkbox', '{business,vendor}', 6, true, true),
  ('a1000000-0000-0000-0000-000000000007', 'Niche',                         'creator-niche',     'What this creator makes content about.',                       'checkbox', '{creator}', 7, true, true),
  ('a1000000-0000-0000-0000-000000000008', 'Platforms',                     'creator-platforms', 'Where this creator posts.',                                    'checkbox', '{creator}', 8, true, true),
  ('a1000000-0000-0000-0000-000000000009', 'Audience Size (Self-Reported)', 'audience-size',     'Total followers across platforms, as the creator reports it.', 'radio',    '{creator}', 9, true, true),
  -- Cuisine (ticket 313): Food & Dining only; the app scopes it, the schema cannot.
  ('a1000000-0000-0000-0000-000000000010', 'Cuisine',                       'cuisine',           'Kinds of food served. Food & Dining only.',                     'checkbox', '{business,vendor}', 10, true, true)
ON CONFLICT (slug) DO NOTHING;


-- =============================================================================
-- SECTION 6: ATTRIBUTE VALUES (selectable options within each group)
-- "Black-Owned" (a2000000-0001-...-001) is the flagship default backfilled in
-- seeds/003_attribute_backfill.sql.
-- =============================================================================

-- Identity & Ownership (full set — BLACQList's flagship differentiator)
INSERT INTO attribute_values (id, group_id, name, slug, display_order, is_active) VALUES
  ('a2000000-0001-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'Black-Owned',                  'black-owned',        1, true),
  ('a2000000-0001-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000001', 'Black-Woman-Owned',            'black-woman-owned',  2, true),
  ('a2000000-0001-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000001', 'Black-Man-Owned',              'black-man-owned',    3, true),
  ('a2000000-0001-0000-0000-000000000004', 'a1000000-0000-0000-0000-000000000001', 'LGBTQ+-Owned',                 'lgbtq-owned',        4, true),
  ('a2000000-0001-0000-0000-000000000005', 'a1000000-0000-0000-0000-000000000001', 'Veteran-Owned',                'veteran-owned',      5, true),
  ('a2000000-0001-0000-0000-000000000006', 'a1000000-0000-0000-0000-000000000001', 'Immigrant-Owned',              'immigrant-owned',    6, true),
  ('a2000000-0001-0000-0000-000000000007', 'a1000000-0000-0000-0000-000000000001', 'Family-Owned',                 'family-owned',       7, true),
  ('a2000000-0001-0000-0000-000000000008', 'a1000000-0000-0000-0000-000000000001', 'Faith-Based',                  'faith-based',        8, true),
  ('a2000000-0001-0000-0000-000000000009', 'a1000000-0000-0000-0000-000000000001', 'Minority-Certified (MBE/DBE)', 'minority-certified', 9, true)
ON CONFLICT (group_id, slug) DO NOTHING;

-- Service Options
INSERT INTO attribute_values (id, group_id, name, slug, display_order, is_active) VALUES
  ('a2000000-0002-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000002', 'In-Store Shopping',     'in-store-shopping',     1, true),
  ('a2000000-0002-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000002', 'Online Orders',         'online-orders',         2, true),
  ('a2000000-0002-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000002', 'Delivery',              'delivery',              3, true),
  ('a2000000-0002-0000-0000-000000000004', 'a1000000-0000-0000-0000-000000000002', 'Curbside Pickup',       'curbside-pickup',       4, true),
  ('a2000000-0002-0000-0000-000000000005', 'a1000000-0000-0000-0000-000000000002', 'Appointment Only',      'appointment-only',      5, true),
  ('a2000000-0002-0000-0000-000000000006', 'a1000000-0000-0000-0000-000000000002', 'Walk-Ins Welcome',      'walk-ins-welcome',      6, true),
  ('a2000000-0002-0000-0000-000000000007', 'a1000000-0000-0000-0000-000000000002', 'Virtual Consultations', 'virtual-consultations', 7, true),
  ('a2000000-0002-0000-0000-000000000008', 'a1000000-0000-0000-0000-000000000002', 'Mobile / On-Site',      'mobile-service',        8, true)
ON CONFLICT (group_id, slug) DO NOTHING;

-- Accessibility
INSERT INTO attribute_values (id, group_id, name, slug, display_order, is_active) VALUES
  ('a2000000-0003-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000003', 'Wheelchair Accessible',   'wheelchair-accessible',   1, true),
  ('a2000000-0003-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000003', 'ADA Compliant',           'ada-compliant',           2, true),
  ('a2000000-0003-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000003', 'Accessible Restroom',     'accessible-restroom',     3, true),
  ('a2000000-0003-0000-0000-000000000004', 'a1000000-0000-0000-0000-000000000003', 'Gender-Neutral Restroom', 'gender-neutral-restroom', 4, true),
  ('a2000000-0003-0000-0000-000000000005', 'a1000000-0000-0000-0000-000000000003', 'Service-Animal Friendly', 'service-animal-friendly', 5, true)
ON CONFLICT (group_id, slug) DO NOTHING;

-- Payment
INSERT INTO attribute_values (id, group_id, name, slug, display_order, is_active) VALUES
  ('a2000000-0004-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000004', 'Cash',               'cash',         1, true),
  ('a2000000-0004-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000004', 'Credit / Debit',     'credit-debit', 2, true),
  ('a2000000-0004-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000004', 'Apple / Google Pay', 'mobile-pay',   3, true),
  ('a2000000-0004-0000-0000-000000000004', 'a1000000-0000-0000-0000-000000000004', 'Cash App',           'cash-app',     4, true),
  ('a2000000-0004-0000-0000-000000000005', 'a1000000-0000-0000-0000-000000000004', 'Zelle',              'zelle',        5, true),
  ('a2000000-0004-0000-0000-000000000006', 'a1000000-0000-0000-0000-000000000004', 'Afterpay / Klarna',  'bnpl',         6, true),
  ('a2000000-0004-0000-0000-000000000007', 'a1000000-0000-0000-0000-000000000004', 'HSA / FSA',          'hsa-fsa',      7, true),
  ('a2000000-0004-0000-0000-000000000008', 'a1000000-0000-0000-0000-000000000004', 'SNAP / EBT',         'snap-ebt',     8, true)
ON CONFLICT (group_id, slug) DO NOTHING;

-- Amenities
INSERT INTO attribute_values (id, group_id, name, slug, display_order, is_active) VALUES
  ('a2000000-0005-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000005', 'Free Wi-Fi',        'free-wifi',       1, true),
  ('a2000000-0005-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000005', 'Parking Available', 'parking',         2, true),
  ('a2000000-0005-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000005', 'Outdoor Seating',   'outdoor-seating', 3, true),
  ('a2000000-0005-0000-0000-000000000004', 'a1000000-0000-0000-0000-000000000005', 'Kid-Friendly',      'kid-friendly',    4, true),
  ('a2000000-0005-0000-0000-000000000005', 'a1000000-0000-0000-0000-000000000005', 'Pet-Friendly',      'pet-friendly',    5, true),
  ('a2000000-0005-0000-0000-000000000006', 'a1000000-0000-0000-0000-000000000005', 'Reservations',      'reservations',    6, true)
ON CONFLICT (group_id, slug) DO NOTHING;

-- Dietary (food-leaning; applies to business + vendor)
INSERT INTO attribute_values (id, group_id, name, slug, display_order, is_active) VALUES
  ('a2000000-0006-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000006', 'Vegan Options', 'vegan-options', 1, true),
  ('a2000000-0006-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000006', 'Vegetarian',    'vegetarian',    2, true),
  ('a2000000-0006-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000006', 'Halal',         'halal',         3, true),
  ('a2000000-0006-0000-0000-000000000004', 'a1000000-0000-0000-0000-000000000006', 'Kosher',        'kosher',        4, true),
  ('a2000000-0006-0000-0000-000000000005', 'a1000000-0000-0000-0000-000000000006', 'Gluten-Free',   'gluten-free',   5, true),
  ('a2000000-0006-0000-0000-000000000006', 'a1000000-0000-0000-0000-000000000006', 'Organic',       'organic',       6, true)
ON CONFLICT (group_id, slug) DO NOTHING;

-- Creator niche (creator pages only)
INSERT INTO attribute_values (id, group_id, name, slug, display_order, is_active) VALUES
  ('a2000000-0007-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000007', 'Food & Drink',         'food-drink',        1, true),
  ('a2000000-0007-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000007', 'Beauty',               'beauty',            2, true),
  ('a2000000-0007-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000007', 'Fashion',              'fashion',           3, true),
  ('a2000000-0007-0000-0000-000000000004', 'a1000000-0000-0000-0000-000000000007', 'Fitness & Wellness',   'fitness-wellness',  4, true),
  ('a2000000-0007-0000-0000-000000000005', 'a1000000-0000-0000-0000-000000000007', 'Travel',               'travel',            5, true),
  ('a2000000-0007-0000-0000-000000000006', 'a1000000-0000-0000-0000-000000000007', 'Parenting & Family',   'parenting-family',  6, true),
  ('a2000000-0007-0000-0000-000000000007', 'a1000000-0000-0000-0000-000000000007', 'Money & Business',     'money-business',    7, true),
  ('a2000000-0007-0000-0000-000000000008', 'a1000000-0000-0000-0000-000000000007', 'Tech',                 'tech',              8, true),
  ('a2000000-0007-0000-0000-000000000009', 'a1000000-0000-0000-0000-000000000007', 'Gaming',               'gaming',            9, true),
  ('a2000000-0007-0000-0000-000000000010', 'a1000000-0000-0000-0000-000000000007', 'Music',                'music',             10, true),
  ('a2000000-0007-0000-0000-000000000011', 'a1000000-0000-0000-0000-000000000007', 'Comedy',               'comedy',            11, true),
  ('a2000000-0007-0000-0000-000000000012', 'a1000000-0000-0000-0000-000000000007', 'Lifestyle',            'lifestyle',         12, true),
  ('a2000000-0007-0000-0000-000000000013', 'a1000000-0000-0000-0000-000000000007', 'Faith',                'faith',             13, true),
  ('a2000000-0007-0000-0000-000000000014', 'a1000000-0000-0000-0000-000000000007', 'Education',            'education',         14, true),
  ('a2000000-0007-0000-0000-000000000015', 'a1000000-0000-0000-0000-000000000007', 'Culture & History',    'culture-history',   15, true),
  ('a2000000-0007-0000-0000-000000000016', 'a1000000-0000-0000-0000-000000000007', 'Home & DIY',           'home-diy',          16, true)
ON CONFLICT (group_id, slug) DO NOTHING;

-- Creator platforms (creator pages only)
INSERT INTO attribute_values (id, group_id, name, slug, display_order, is_active) VALUES
  ('a2000000-0008-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000008', 'Instagram',            'instagram',         1, true),
  ('a2000000-0008-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000008', 'TikTok',               'tiktok',            2, true),
  ('a2000000-0008-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000008', 'YouTube',              'youtube',           3, true),
  ('a2000000-0008-0000-0000-000000000004', 'a1000000-0000-0000-0000-000000000008', 'Podcast',              'podcast',           4, true),
  ('a2000000-0008-0000-0000-000000000005', 'a1000000-0000-0000-0000-000000000008', 'Twitch',               'twitch',            5, true),
  ('a2000000-0008-0000-0000-000000000006', 'a1000000-0000-0000-0000-000000000008', 'Facebook',             'facebook',          6, true),
  ('a2000000-0008-0000-0000-000000000007', 'a1000000-0000-0000-0000-000000000008', 'X',                    'x',                 7, true),
  ('a2000000-0008-0000-0000-000000000008', 'a1000000-0000-0000-0000-000000000008', 'LinkedIn',             'linkedin',          8, true),
  ('a2000000-0008-0000-0000-000000000009', 'a1000000-0000-0000-0000-000000000008', 'Substack / Blog',      'substack-blog',     9, true)
ON CONFLICT (group_id, slug) DO NOTHING;

-- Audience size, self-reported (creator pages only; radio, pick one)
INSERT INTO attribute_values (id, group_id, name, slug, display_order, is_active) VALUES
  ('a2000000-0009-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000009', 'Under 10K',            'under-10k',         1, true),
  ('a2000000-0009-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000009', '10K to 50K',           '10k-50k',           2, true),
  ('a2000000-0009-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000009', '50K to 250K',          '50k-250k',          3, true),
  ('a2000000-0009-0000-0000-000000000004', 'a1000000-0000-0000-0000-000000000009', '250K to 1M',           '250k-1m',           4, true),
  ('a2000000-0009-0000-0000-000000000005', 'a1000000-0000-0000-0000-000000000009', '1M+',                  '1m-plus',           5, true)
ON CONFLICT (group_id, slug) DO NOTHING;

-- Cuisine (ticket 313; Food & Dining pages, pick any)
INSERT INTO attribute_values (id, group_id, name, slug, display_order, is_active) VALUES
  ('a2000000-0010-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000010', 'Soul Food & Southern', 'soul-food-southern',  1, true),
  ('a2000000-0010-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000010', 'Caribbean',            'caribbean',           2, true),
  ('a2000000-0010-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000010', 'West African',         'west-african',        3, true),
  ('a2000000-0010-0000-0000-000000000004', 'a1000000-0000-0000-0000-000000000010', 'East African',         'east-african',        4, true),
  ('a2000000-0010-0000-0000-000000000005', 'a1000000-0000-0000-0000-000000000010', 'Cajun & Creole',       'cajun-creole',        5, true),
  ('a2000000-0010-0000-0000-000000000006', 'a1000000-0000-0000-0000-000000000010', 'BBQ & Smokehouse',     'bbq-smokehouse',      6, true),
  ('a2000000-0010-0000-0000-000000000007', 'a1000000-0000-0000-0000-000000000010', 'Seafood',              'seafood',             7, true),
  ('a2000000-0010-0000-0000-000000000008', 'a1000000-0000-0000-0000-000000000010', 'Vegan & Plant-Based',  'vegan-plant-based',   8, true),
  ('a2000000-0010-0000-0000-000000000009', 'a1000000-0000-0000-0000-000000000010', 'Breakfast & Brunch',   'breakfast-brunch',    9, true),
  ('a2000000-0010-0000-0000-000000000010', 'a1000000-0000-0000-0000-000000000010', 'Burgers & Sandwiches', 'burgers-sandwiches',  10, true),
  ('a2000000-0010-0000-0000-000000000011', 'a1000000-0000-0000-0000-000000000010', 'Chicken & Wings',      'chicken-wings',       11, true),
  ('a2000000-0010-0000-0000-000000000012', 'a1000000-0000-0000-0000-000000000010', 'Pizza',                'pizza',               12, true),
  ('a2000000-0010-0000-0000-000000000013', 'a1000000-0000-0000-0000-000000000010', 'Latin & Afro-Latin',   'latin-afro-latin',    13, true),
  ('a2000000-0010-0000-0000-000000000014', 'a1000000-0000-0000-0000-000000000010', 'American',             'american',            14, true),
  ('a2000000-0010-0000-0000-000000000015', 'a1000000-0000-0000-0000-000000000010', 'Fusion',               'fusion',              15, true)
ON CONFLICT (group_id, slug) DO NOTHING;


-- =============================================================================
-- SEED COMPLETE
-- Summary:
--   states:     51 rows (50 US states + DC)
--   cities:     13 rows (3 primary launch + 10 secondary)
--   categories: 26 top-level + 197 subcategories = 223 total rows
--               (180 active subcategories + 17 retired, is_active = false)
--   plans:      4 rows (free, starter, growth, premium)
--   attribute_groups: 10 rows; attribute_values: 87 rows
--
-- NEXT STEPS:
--   1. Verify row counts: SELECT COUNT(*) FROM states; -- expect 51
--   2. Verify row counts: SELECT COUNT(*) FROM cities; -- expect 13
--   3. Verify row counts: SELECT COUNT(*) FROM categories; -- expect 223
--   4. Verify row counts: SELECT COUNT(*) FROM plans;  -- expect 3
--   5. For dev/staging: run supabase/seeds/005_test_users.sql and 006_test_user_roles.sql
--   6. For staging/production: run supabase/seeds/007_listings.sql and following files
--   7. BEFORE V1 LAUNCH: replace Stripe price ID placeholders in plans table
-- =============================================================================

COMMIT;
