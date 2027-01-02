// The words people type that a category name does not say.
//
// lib/search/assist.ts already matches a search against every category's own
// name and slug, so "plumbing" finds Plumbing with no help. This list is for the
// rest: someone who types "plumber", "leak" or "toilet" means Plumbing too, and
// a category chip is a far better answer to that search than a blank page.
//
// Rules for adding words:
//   * Only words a real person would type for this category. No guesses at SEO.
//   * Lowercase. Plurals are optional, the matcher folds "braids" to "braid".
//   * A phrase ("mother's day") matches only when the whole phrase is in the
//     search, so it can be more specific than its single words.
//   * Keep a word on one category unless it truly means both.
//   * Every key must be a real slug. tests/search-assist.test.ts checks each
//     one against seed.sql plus the category migrations, so a renamed category fails loudly
//     instead of quietly dropping out of search help.

export const CATEGORY_KEYWORDS: Readonly<Record<string, readonly string[]>> = {
  // Travel & Transportation
  'travel-agencies': [
    'trip', 'vacation', 'flight', 'cruise', 'tour', 'honeymoon', 'getaway', 'passport',
    'abroad', 'international', 'destination', 'resort', 'itinerary', 'travel agent',
    'solo travel', 'group trip',
  ],
  'car-services-black-cars': ['chauffeur', 'limo', 'limousine', 'driver', 'black car', 'sedan'],
  'shuttle-airport-transport': ['airport', 'shuttle', 'ride to the airport'],
  'delivery-services': ['courier', 'deliver', 'errand'],
  'freight-logistics': ['trucking', 'shipping', 'logistic', 'freight'],
  'hotels-stays': ['hotel', 'bed and breakfast', 'inn', 'lodging', 'motel', 'boutique hotel', 'place to stay'],

  // Food & Dining
  // No lone "food" or "chicken": both sit in other categories' searches
  // ("food truck", "pet food", "chicken coop") [ticket 313].
  restaurants: [
    'eat', 'dinner', 'lunch', 'brunch', 'breakfast', 'soul food', 'bbq', 'barbecue',
    'wings', 'seafood', 'vegan', 'caribbean', 'jamaican', 'african', 'ethiopian', 'nigerian',
    'haitian', 'cajun', 'creole', 'pizza', 'burger', 'tacos', 'fried chicken', 'fish fry', 'jerk',
  ],
  // "Dessert" is Ice Cream & Desserts' own name word.
  'bakeries-pastry-shops': ['cake', 'cupcake', 'pie', 'cookie', 'bread', 'pastry', 'sweets'],
  'cafes-coffee': ['coffee', 'latte', 'espresso', 'tea', 'cafe'],
  'bars-lounges': ['drinks', 'cocktail', 'wine bar', 'hookah', 'nightlife', 'lounge'],
  // Not a lone "truck": that is towing and freight too.
  'food-trucks': ['food truck', 'food trailer'],
  'wine-beer-spirits': ['wine', 'beer', 'liquor', 'liquor store', 'brewery', 'winery', 'distillery', 'spirits', 'bourbon', 'whiskey', 'craft beer'],
  'grocery-markets': ['grocery', 'groceries', 'produce', 'market', 'supermarket'],
  'ice-cream-desserts': ['ice cream', 'creamery', 'gelato', 'frozen custard', 'sorbet', 'sundae', 'frozen yogurt'],
  'juice-bars-smoothies': ['juice', 'smoothie', 'acai'],
  'meal-prep-delivery': ['meal prep', 'meals', 'personal chef', 'chef'],
  'catering-events-food': ['catering', 'caterer', 'bartender', 'bartending', 'mobile bar'],

  // Beauty & Grooming
  'barber-shops': ['barber', 'haircut', 'fade', 'lineup', 'shape up', 'beard', 'grooming', 'shave', 'mens grooming'],
  'braiding-extensions': ['braid', 'knotless', 'box braids', 'weave', 'wig', 'sew in', 'extension', 'cornrow', 'twist'],
  'hair-salons': ['hair', 'hairstylist', 'stylist', 'silk press', 'relaxer', 'blowout', 'hair color'],
  'locs-natural-hair': ['loc', 'dreads', 'dreadlocks', 'retwist', 'natural hair', 'afro'],
  'estheticians-skincare': ['facial', 'skin', 'skincare', 'acne', 'waxing'],
  'lash-brow': ['lash', 'lashes', 'eyelash', 'lash extensions', 'lash lift', 'brow', 'brows', 'eyebrow', 'microblading', 'brow lamination'],
  'tattoo-piercing': ['tattoo', 'tattoo artist', 'tattoo shop', 'piercing', 'piercer', 'body piercing'],
  'makeup-artists': ['makeup', 'mua', 'glam'],
  'nail-salons-spas': ['nails', 'manicure', 'pedicure', 'acrylics', 'gel'],
  'beauty-supply': ['beauty supply', 'hair care products', 'hair products', 'cosmetics store', 'cosmetics'],

  // Healthcare and wellness
  dentists: ['dentist', 'teeth', 'tooth', 'dental', 'orthodontist', 'braces', 'cleaning teeth'],
  // Ticket 295: "internal medicine" otherwise lands on Specialty Medicine by name.
  'primary-care-physicians': ['doctor', 'physician', 'checkup', 'physical exam', 'clinic', 'primary care', 'family medicine', 'internal medicine', 'internist'],
  'mental-health-therapy': ['therapist', 'therapy', 'counselor', 'counseling', 'psychiatrist', 'psychologist', 'anxiety', 'depression', 'family therapy', 'marriage counseling'],
  'urgent-care': ['urgent', 'walk in clinic'],
  'vision-optometry': ['eye', 'eyes', 'glasses', 'contacts', 'optometrist', 'eye doctor'],
  'telehealth-services': ['virtual doctor', 'online doctor', 'telemedicine'],
  pharmacies: ['pharmacy', 'pharmacist', 'prescription', 'drugstore', 'rx'],
  'specialty-medicine': ['dermatologist', 'obgyn', 'ob gyn', 'obstetrician', 'gynecologist', 'cardiologist', 'specialist'],
  'doulas-midwives': ['doula', 'midwife', 'birth doula', 'postpartum', 'birth worker', 'lactation', 'home birth'],
  'home-health-senior-care': ['caregiver', 'home care', 'home health', 'senior care', 'elder care', 'home health aide', 'assisted living', 'hospice'],
  'pediatric-healthcare': ['pediatrician', 'kids doctor'],
  'fitness-studios': ['gym', 'workout', 'fitness', 'spin'],
  'dance-studios': ['dance', 'dance class', 'dance studio', 'ballet', 'hip hop dance', 'dancer'],
  'martial-arts-boxing': ['boxing', 'karate', 'taekwondo', 'jiu jitsu', 'bjj', 'mma', 'kickboxing', 'self defense', 'martial arts'],
  'personal-trainers': ['trainer', 'personal training', 'weight loss'],
  'yoga-pilates': ['yoga', 'pilates', 'meditation'],
  'massage-therapy': ['massage', 'bodywork'],
  'chiropractic-physical-therapy': ['chiropractor', 'back pain', 'physical therapy', 'pt'],
  'nutritionists-dietitians': ['nutrition', 'diet', 'dietitian', 'nutritionist'],
  'holistic-integrative-health': ['holistic', 'herbal', 'acupuncture', 'reiki', 'naturopath'],

  // Home and trades
  plumbing: ['plumber', 'leak', 'pipe', 'toilet', 'drain', 'water heater', 'clog'],
  electricians: ['electrician', 'electrical', 'wiring', 'outlet', 'breaker', 'lighting'],
  hvac: ['ac', 'air conditioning', 'heating', 'furnace', 'heat pump', 'air conditioner'],
  'general-contractors': ['contractor', 'builder', 'construction', 'remodel', 'addition'],
  'carpentry-woodworking': ['carpenter', 'cabinets', 'deck', 'woodwork'],
  roofing: ['roof', 'roofer', 'shingles', 'roof repair', 'gutters'],
  'pest-control': ['exterminator', 'pest', 'termite', 'roaches', 'bed bugs', 'rodent', 'mice'],
  'locksmith-security': ['locksmith', 'lockout', 'locked out', 'rekey', 'alarm system'],
  'flooring-tile': ['floor', 'tile', 'hardwood', 'carpet'],
  'painting-finishing': ['painter', 'paint'],
  'cleaning-services': ['cleaner', 'maid', 'housekeeping', 'janitorial', 'deep clean', 'house cleaning'],
  // Ticket 294: closet systems, shelving and furniture assembly are booked by the job.
  // No lone "repair": cars, phones and bikes get repaired too [ticket 313].
  'home-repair-renovation': ['handyman', 'home repair', 'house repair', 'renovation', 'fix', 'windows', 'closet install', 'closet system', 'shelving', 'shelves', 'furniture assembly'],
  'landscaping-outdoor': ['lawn', 'yard', 'landscaper', 'mowing', 'garden', 'tree', 'hardscape', 'irrigation', 'sod'],
  // Ticket 294. Laundry & Dry Cleaning is new; Organizing & Staging and Smart
  // Home Installation had no words of their own.
  'laundry-dry-cleaning': ['laundry', 'laundromat', 'dry cleaner', 'wash and fold', 'wash fold', 'coin laundry', 'laundry pickup', 'laundry delivery'],
  // Never a lone "organizer": event organizers are Event Planning.
  'organizing-staging': ['professional organizer', 'home organizer', 'closet organizer', 'closet', 'pantry', 'declutter', 'decluttering', 'home staging', 'stager'],
  'smart-home-installation': ['tv mounting', 'tv mount', 'mount tv', 'tv install', 'home theater', 'security camera', 'smart home', 'doorbell camera'],
  'moving-storage': ['mover', 'movers', 'moving', 'storage'],
  'interior-design': ['interior designer', 'decorating', 'decorator'],
  'furniture-decor': ['furniture', 'decor', 'sofa', 'couch'],

  // Legal, money and business
  'law-legal-services': ['lawyer', 'attorney', 'legal', 'law firm', 'law office', 'legal services', 'divorce', 'immigration', 'injury', 'criminal defense'],
  'estate-planning': ['will', 'trust', 'probate', 'estate'],
  'accounting-tax-preparation': ['accountant', 'cpa', 'bookkeeping', 'bookkeeper', 'payroll', 'taxes', 'tax return', 'irs', 'tax preparer', 'tax prep'],
  'credit-repair-financial-coaching': ['credit', 'credit score', 'budget', 'debt', 'financial literacy'],
  'banks-credit-unions': ['bank', 'banking', 'checking account', 'savings account', 'credit union'],
  'mortgage-lending': ['mortgage', 'loan', 'home loan', 'refinance', 'lender'],
  'financial-planning-wealth': ['financial advisor', 'investing', 'retirement', 'wealth'],
  insurance: ['insurance', 'life insurance', 'car insurance', 'health insurance'],
  'real-estate': ['realtor', 'real estate agent', 'buy a house', 'homes for sale', 'property', 'rent', 'apartment'],
  'notary-document-services': ['notary', 'notarize', 'apostille'],
  'business-consulting': ['consultant', 'startup', 'business plan', 'small business help'],
  'business-formation-incorporation': ['llc', 'incorporate', 'start a business'],
  // Ticket 511. No lone "supply" or "supplies": beauty, party and pet supplies
  // have their own categories.
  'architects-engineers': ['architect', 'architecture', 'architectural', 'engineering firm', 'civil engineer', 'structural engineer', 'mechanical engineer', 'surveyor', 'land survey', 'blueprints', 'drafting'],
  'business-supplies-wholesale': ['wholesale', 'wholesaler', 'distributor', 'office supplies', 'medical supplies', 'janitorial supplies', 'building materials', 'packaging'],
  'coworking-office-space': ['coworking', 'co working', 'office space', 'shared office', 'desk rental', 'private office', 'meeting room'],

  // Education and family
  'academic-tutoring': ['tutor', 'tutoring', 'homework', 'math', 'reading', 'science', 'english'],
  // No "act": it is an everyday word ("act now", "acting class").
  'test-preparation': ['sat', 'act prep', 'gre', 'gmat', 'lsat', 'test prep'],
  'college-prep-counseling': ['college', 'admissions', 'scholarship', 'fafsa'],
  // "college" stays with College Prep; a college's own name already matches it.
  'colleges-universities': ['university', 'hbcu', 'black college'],
  'stem-technology-education': ['coding', 'robotics', 'stem', 'code camp'],
  'cooking-classes': ['cooking class', 'cooking school', 'culinary class', 'learn to cook'],
  'music-lessons': ['piano', 'guitar', 'drums', 'voice lessons', 'singing'],
  'after-school-programs': ['after school', 'summer camp', 'camp', 'youth program', 'youth programs'],
  'childcare-centers': ['daycare', 'day care', 'preschool', 'child care', 'pre k', 'early learning'],
  'nannies-au-pairs': ['nanny', 'babysitter', 'sitter'],
  'youth-sports-activities': ['kids sports', 'basketball', 'football', 'soccer', 'swim lessons', 'gymnastics'],

  // Shopping and gifts
  'gift-shops': ['gift', 'present', 'birthday', "mother's day", "father's day", 'anniversary', 'christmas', 'holiday'],
  'bike-shops': ['bike', 'bicycle', 'cycling', 'bike repair', 'ebike'],
  'candles-home-fragrance': ['candle', 'incense', 'fragrance'],
  'handmade-artisan-goods': ['handmade', 'crafts', 'artisan'],
  'cultural-heritage-products': ['kente', 'african print', 'ankara', 'heritage', 'juneteenth'],
  // Bath & Body (ticket 257) took soap, body butter and shea butter. No
  // "bathroom" here: it means remodels and plumbing too (its intent family
  // reaches this category through bath, soap and lotion).
  'bath-body': [
    'bath', 'soap', 'body wash', 'bath bomb', 'bath salts', 'lotion', 'body butter',
    'body oil', 'body scrub', 'toiletries', 'deodorant', 'shower gel', 'shea butter',
  ],
  'health-wellness-products': ['skincare products', 'sea moss', 'supplements', 'black seed oil', 'black seed', 'essential oil', 'organic', 'natural products', 'herbs'],
  bookstores: ['books', 'bookstore', 'book shop'],
  'clothing-boutiques': ['clothes', 'clothing', 'boutique', 'outfit', 'dress'],
  'accessories-jewelry': ['jewelry', 'earrings', 'necklace', 'bracelet', 'rings', 'handbag', 'purse', 'bags'],
  'shoe-stores': ['shoes', 'sneakers', 'boots', 'heels'],
  'streetwear-urban-fashion': ['streetwear', 'hoodie', 'tees', 't-shirt', 'hat'],
  'tailoring-alterations': ['tailor', 'alterations', 'hem'],
  'swimwear-activewear': ['swimwear', 'swimsuit', 'bikini', 'activewear', 'athleisure', 'leggings', 'workout clothes'],
  'secondhand-vintage': ['thrift', 'thrift store', 'vintage', 'consignment', 'resale', 'secondhand'],
  'formal-occasion-wear': ['suit', 'tux', 'tuxedo', 'gown', 'prom', 'wedding dress', 'bridal', 'bridesmaid'],

  // Events and media
  'event-planning': ['party', 'wedding', 'planner', 'party planner', 'event planner', 'party planning', 'event planning', 'baby shower', 'quinceanera', 'event'],
  'venue-rental': ['venue', 'event space', 'hall', 'banquet'],
  'djs-live-music': ['dj', 'band', 'live music', 'musician', 'singer'],
  'balloon-floral-design': ['balloons', 'flowers', 'florist', 'bouquet', 'flower shop', 'balloon arch'],
  'party-supplies-rentals': ['rentals', 'tables', 'chairs', 'bounce house', 'tent'],
  'photo-video-booths': ['photo booth', '360 booth'],
  // A lone "photographer" or "photoshoot" is General Photography; the
  // kinds below take the phrases [ticket 313].
  'wedding-photography': ['wedding photographer', 'engagement photos'],
  'portrait-photography': ['headshots', 'portraits', 'family photos', 'family photographer', 'maternity photos', 'newborn photos'],
  'event-photography': ['event photographer', 'party photographer'],
  'commercial-photography': ['product photography', 'product photos', 'commercial photographer', 'brand photography'],
  'real-estate-photography': ['real estate photographer', 'real estate photos', 'drone photography', 'listing photos'],
  photography: ['photographer', 'photos', 'photoshoot', 'photo shoot'],
  'videography-film': ['videographer', 'video', 'film', 'filmmaker'],
  'content-creation-reels': ['reels', 'ugc', 'content creator', 'content creation'],
  // No lone "studio": dance, tattoo, photo and yoga studios too.
  'music-recording': ['recording studio', 'music studio', 'producer', 'beats', 'mixing', 'sound engineer', 'audio engineer', 'sound', 'audio'],
  // Ticket 326. Their own names already answer "singer", "musician", "dancer"
  // and "choreographer" (lib/search/assist.ts reads the name first), and
  // those words stay with DJs & Live Music and Dance Studios here.
  'musicians-singers': ['vocalist', 'rapper', 'songwriter', 'recording artist'],
  'dancers-choreographers': ['choreography', 'backup dancer'],
  'graphic-design': ['logo', 'flyer', 'graphic designer'],
  'web-app-design': ['website', 'web design', 'web designer'],
  // No "play" or "show": playgrounds, show rooms, TV shows.
  'theater-performing-arts': ['theater', 'theatre', 'stage play', 'musical', 'acting class'],
  'museums-galleries': ['museum', 'gallery', 'exhibit', 'art show'],
  'visual-art-illustration': ['artist', 'illustrator', 'illustration', 'mural', 'muralist', 'portrait painting', 'commission art'],
  'art-classes': ['art class', 'painting class', 'sip and paint', 'paint and sip', 'pottery class', 'art workshop', 'drawing class'],
  'poetry-spoken-word': ['poetry', 'poet', 'spoken word', 'open mic', 'poetry slam'],
  'cultural-events-festivals': ['festival', 'juneteenth festival', 'parade', 'cultural event', 'kwanzaa'],
  'cultural-organizations': ['cultural center', 'heritage society', 'historical society', 'cultural organization'],
  'entertainment-booking': ['booking agent', 'talent agency', 'book a performer', 'comedian', 'host mc', 'emcee'],

  // Tech and marketing
  'software-development': ['developer', 'programmer', 'software', 'app', 'app developer', 'mobile app', 'iphone app', 'software engineer'],
  'it-support-managed-services': ['computer repair', 'it support', 'tech support', 'laptop', 'network'],
  cybersecurity: ['cyber security', 'infosec', 'penetration testing', 'data breach', 'hacked'],
  'data-analytics': ['data analyst', 'dashboards', 'business intelligence', 'power bi', 'tableau', 'data science'],
  'tech-consulting': ['tech consultant', 'it consultant', 'fractional cto', 'digital transformation'],
  'ecommerce-solutions': ['shopify', 'online store', 'ecommerce', 'e commerce', 'woocommerce'],
  'social-media-management': ['social media', 'instagram', 'tiktok', 'content manager'],
  'seo-digital-advertising': ['seo', 'google ads', 'ads', 'advertising'],
  'pr-communications': ['publicist', 'pr', 'press'],
  'brand-strategy': ['branding', 'brand strategist', 'rebrand', 'brand identity'],
  'email-marketing': ['newsletter design', 'email campaign', 'mailchimp', 'klaviyo'],
  'influencer-marketing': ['influencer campaign', 'brand deals', 'influencer agency'],

  // Pets
  'veterinary-care': ['vet', 'veterinarian', 'animal hospital'],
  'pet-grooming': ['dog grooming', 'groomer'],
  'dog-walking-pet-sitting': ['dog walker', 'pet sitter', 'dog sitter', 'boarding'],
  'pet-training': ['dog trainer', 'obedience'],
  'pet-supplies-accessories': ['pet store', 'pet food', 'dog food', 'pet supplies', 'dog treats', 'cat food'],

  // Automotive
  'auto-repair-mechanics': ['mechanic', 'car repair', 'oil change', 'brakes', 'transmission', 'engine'],
  'car-detailing': ['detail', 'car wash', 'detailer'],
  'towing-roadside': ['tow', 'tow truck', 'roadside'],
  'tire-wheel-services': ['tires', 'rims', 'flat tire'],
  'auto-body-paint': ['body shop', 'collision', 'dent repair', 'auto paint', 'bumper'],
  'car-rental': ['rent a car', 'car rental', 'rental car', 'van rental', 'truck rental'],
  'car-dealers': ['dealership', 'car dealer', 'new cars', 'used cars', 'buy a car'],

  // Community
  'churches-places-of-worship': ['church', 'worship', 'mosque', 'ministry', 'faith'],
  'nonprofits-community-orgs': ['nonprofit', 'non profit', 'charity', 'volunteer', 'community'],
  'mentorship-programs': ['mentor', 'mentorship'],
  'funeral-homes-memorial': ['funeral', 'funeral home', 'mortuary', 'mortician', 'cremation', 'memorial', 'burial', 'obituary'],
  'career-coaching': ['career', 'job search', 'career coach', 'resume', 'interview', 'cover letter'],
  'temp-contract-staffing': ['temp', 'staffing agency', 'jobs'],
  'executive-search': ['headhunter', 'executive recruiter', 'executive search', 'recruiter'],
  'workforce-development': ['job training', 'workforce training', 'apprenticeship', 'reentry program', 'job readiness'],
  'hr-staffing': ['human resources', 'hr consultant', 'hr services', 'employee handbook'],
  'support-groups-recovery': ['support group', 'recovery', 'sobriety', 'grief support', 'aa meeting', 'addiction'],

  // Farms
  'farms-farm-stands': ['farm', 'farmer', 'eggs', 'farmers market', 'csa'],
  'plant-shops-nurseries': ['plants', 'nursery', 'houseplants'],
  'urban-farming-community-gardens': ['community garden', 'urban farm', 'urban farming', 'garden plot'],
  'eco-friendly-services': ['eco friendly', 'green cleaning', 'solar', 'sustainable', 'zero waste'],
  'composting-recycling': ['compost', 'composting', 'recycling', 'recycle', 'food scraps'],

  // Books and publishing
  'authors-writers': ['author', 'writer', 'novelist', 'ghostwriter', 'copywriter'],
  'independent-publishers': ['publisher', 'publishing house', 'small press', 'indie press'],
  'self-publishing-services': ['self publishing', 'self publish', 'book editor', 'book cover design', 'publish my book'],
  'book-clubs-literary-events': ['book club', 'reading group', 'literary event', 'author talk', 'book signing'],

  // Media (ticket 313)
  'news-media-outlets': ['newspaper', 'magazine', 'radio station', 'news', 'news outlet', 'tv station', 'journalist'],
  'printing-signage': ['print shop', 'printer', 'printing', 'signs', 'banner', 'business cards', 'screen printing', 'vinyl signs'],

  // Creators & Influencers
  influencers: ['influencer', 'brand ambassador', 'lifestyle influencer'],
  'video-creators': ['youtuber', 'youtube channel', 'video creator', 'vlogger'],
  podcasters: ['podcast', 'podcaster', 'podcast host'],
  streamers: ['streamer', 'twitch', 'live stream', 'gaming stream'],
  'writers-newsletters': ['newsletter', 'substack', 'blogger', 'blog'],
}
