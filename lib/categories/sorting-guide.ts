/**
 * The "Help me choose" guide on step 1 of /add-business (ticket 125).
 *
 * [Decision — founder, 2026-10-05] Owners get stuck picking a listing type and
 * a category, so step 1 asks two plain questions and suggests both:
 *
 *   1. "What do customers come to you for?"  → a short list of categories
 *   2. "Where do they get it?"                → location type, and a nudge on
 *                                               the listing type
 *   3. "Which fits best?"                     → the owner picks one
 *
 * There's also a "Type what you do" search that matches category names plus
 * common words ("barber", "lawyer", "candles").
 *
 * Rules only, no AI, so it is instant and the same for everyone. Every field
 * the guide fills stays editable.
 *
 * This file is the ONE place the answers, the category lists and the search
 * words live. tests/sorting-guide.test.ts checks every slug here against
 * supabase/seed.sql, so a renamed category fails the build instead of quietly
 * dropping out of the guide. At runtime a slug that isn't in the live tree is
 * skipped, never shown.
 *
 * Pure and client-safe.
 */

import type { LocationType } from '@/lib/constants/listing'
import { TYPE_CATEGORY_SLUGS, typeExcludedSlugs } from '@/lib/listings/type-shortcuts'

export interface GuideCategory {
  id: string
  name: string
  slug: string
  parent_id: string | null
}

/** The listing types the add-business form offers. Events and jobs list elsewhere. */
export type GuideEntityType =
  | 'business'
  | 'restaurant'
  | 'service_provider'
  | 'creative'
  | 'professional'
  | 'vendor'

export const GUIDE_TYPE_LABELS: Record<GuideEntityType, string> = {
  business: 'Business',
  restaurant: 'Restaurant',
  service_provider: 'Service Provider',
  creative: 'Creative',
  professional: 'Professional',
  vendor: 'Vendor',
}

// ── Question 2: where customers get it ──────────────────────────────────────

export type GuideWhereId = 'visit' | 'come_to_them' | 'online' | 'popups'

export interface GuideWhere {
  id: GuideWhereId
  label: string
  hint: string
  locationType: LocationType
}

export const GUIDE_WHERE: readonly GuideWhere[] = [
  {
    id: 'visit',
    label: 'A Place They Visit',
    hint: 'A shop, studio, office or restaurant',
    locationType: 'physical',
  },
  {
    id: 'come_to_them',
    label: 'I Come to Them',
    hint: 'Homes, offices or events',
    locationType: 'service_area',
  },
  {
    id: 'online',
    label: 'Online or Shipped',
    hint: 'Online sessions, a web shop, or mail orders',
    locationType: 'virtual',
  },
  {
    id: 'popups',
    label: 'Pop-Ups and Markets',
    hint: 'Markets, festivals, a truck or a booth',
    locationType: 'traveling',
  },
]

// ── Question 1: what customers come for ─────────────────────────────────────

export interface GuideCandidate {
  slug: string
  /** Where this category is the strongest fit. Those rise to the top. */
  fits?: readonly GuideWhereId[]
}

export interface GuideAnswer {
  id: string
  label: string
  hint: string
  candidates: readonly GuideCandidate[]
  /** Makers and sellers list as a Vendor unless their category says otherwise. */
  leansVendor?: boolean
}

const c = (slug: string, ...fits: GuideWhereId[]): GuideCandidate => ({ slug, fits })

export const GUIDE_ANSWERS: readonly GuideAnswer[] = [
  {
    id: 'food',
    label: 'Food and Drink',
    hint: 'Restaurants, bakeries, catering, groceries',
    candidates: [
      c('restaurants', 'visit'),
      c('cafes-coffee', 'visit'),
      c('bakeries-pastry-shops', 'visit', 'online'),
      c('bars-lounges', 'visit'),
      c('catering-events-food', 'come_to_them'),
      c('food-trucks', 'popups'),
      c('meal-prep-delivery', 'online', 'come_to_them'),
      c('juice-bars-smoothies', 'visit', 'popups'),
      c('grocery-markets', 'visit'),
      c('ice-cream-desserts', 'visit', 'popups'),
      c('wine-beer-spirits', 'visit'),
    ],
  },
  {
    id: 'beauty',
    label: 'Hair, Beauty and Self-Care',
    hint: 'Hair, barbers, braids, nails, skin, makeup',
    candidates: [
      c('hair-salons', 'visit'),
      c('barber-shops', 'visit'),
      c('braiding-extensions', 'visit', 'come_to_them'),
      c('locs-natural-hair', 'visit'),
      c('nail-salons-spas', 'visit'),
      c('estheticians-skincare', 'visit'),
      c('makeup-artists', 'come_to_them'),
      c('beauty-supply', 'visit', 'online'),
      c('massage-therapy', 'visit', 'come_to_them'),
      c('lash-brow', 'visit', 'come_to_them'),
      c('tattoo-piercing', 'visit'),
    ],
  },
  {
    id: 'health',
    label: 'Health and Fitness',
    hint: 'Gyms, trainers, therapy, doctors, dentists',
    candidates: [
      c('fitness-studios', 'visit'),
      c('personal-trainers', 'come_to_them', 'online'),
      c('yoga-pilates', 'visit', 'online'),
      c('mental-health-therapy', 'visit', 'online'),
      c('nutritionists-dietitians', 'online'),
      c('holistic-integrative-health', 'visit'),
      c('chiropractic-physical-therapy', 'visit'),
      c('primary-care-physicians', 'visit'),
      c('dentists', 'visit'),
      c('vision-optometry', 'visit'),
      c('specialty-medicine', 'visit'),
      c('telehealth-services', 'online'),
      c('pharmacies', 'visit'),
      c('urgent-care', 'visit'),
      c('pediatric-healthcare', 'visit'),
      c('doulas-midwives', 'come_to_them'),
      c('home-health-senior-care', 'come_to_them'),
      c('dance-studios', 'visit'),
      c('martial-arts-boxing', 'visit'),
    ],
  },
  {
    id: 'money_law',
    label: 'Help with Money, Law or Business',
    hint: 'Lawyers, taxes, insurance, real estate, consulting',
    candidates: [
      c('law-legal-services', 'visit'),
      c('accounting-tax-preparation', 'visit', 'online'),
      c('financial-planning-wealth', 'online'),
      c('credit-repair-financial-coaching', 'online'),
      c('insurance', 'visit'),
      c('real-estate', 'come_to_them'),
      c('mortgage-lending'),
      c('banks-credit-unions', 'visit', 'online'),
      c('business-consulting', 'online'),
      c('business-formation-incorporation', 'online'),
      c('estate-planning'),
      c('notary-document-services', 'come_to_them'),
      c('coworking-office-space', 'visit'),
      // Ticket 511.
      c('architects-engineers'),
      c('business-supplies-wholesale', 'online'),
      c('temp-contract-staffing'),
      c('hr-staffing', 'online'),
      c('executive-search', 'online'),
      c('workforce-development'),
    ],
  },
  {
    id: 'tech',
    label: 'Tech and Digital',
    hint: 'IT help, software, apps, websites, data',
    candidates: [
      c('it-support-managed-services', 'come_to_them'),
      c('software-development', 'online'),
      c('web-app-design', 'online'),
      c('cybersecurity', 'online'),
      c('data-analytics', 'online'),
      c('tech-consulting', 'online'),
      c('ecommerce-solutions', 'online'),
    ],
  },
  {
    id: 'creative',
    label: 'Creative Work',
    hint: 'Photo, video, design, music, writing, marketing',
    candidates: [
      c('photography', 'come_to_them'),
      c('videography-film', 'come_to_them'),
      c('graphic-design', 'online'),
      c('music-recording', 'visit'),
      // Ticket 326.
      c('musicians-singers', 'come_to_them'),
      c('dancers-choreographers', 'come_to_them'),
      c('visual-art-illustration', 'online', 'popups'),
      c('content-creation-reels', 'online'),
      c('brand-strategy', 'online'),
      c('social-media-management', 'online'),
      c('authors-writers', 'online'),
      c('wedding-photography', 'come_to_them'),
      c('portrait-photography', 'visit'),
      c('event-photography', 'come_to_them'),
      c('commercial-photography'),
      c('real-estate-photography', 'come_to_them'),
      c('seo-digital-advertising', 'online'),
      c('email-marketing', 'online'),
      c('influencer-marketing', 'online'),
      c('pr-communications', 'online'),
      c('printing-signage', 'visit', 'online'),
      c('news-media-outlets', 'online'),
      c('theater-performing-arts', 'visit'),
      c('poetry-spoken-word', 'popups'),
      c('independent-publishers', 'online'),
      c('self-publishing-services', 'online'),
    ],
  },
  {
    id: 'make_sell',
    label: 'Things I Make or Sell',
    hint: 'Clothing, jewelry, candles, gifts, body care',
    leansVendor: true,
    candidates: [
      c('clothing-boutiques', 'visit', 'online'),
      c('accessories-jewelry', 'online', 'popups'),
      c('streetwear-urban-fashion', 'online', 'popups'),
      c('candles-home-fragrance', 'online', 'popups'),
      c('handmade-artisan-goods', 'popups', 'online'),
      c('health-wellness-products', 'online'),
      c('bath-body', 'online', 'popups'),
      c('gift-shops', 'visit'),
      c('cultural-heritage-products', 'popups'),
      c('bookstores', 'visit'),
      c('secondhand-vintage', 'visit', 'popups'),
      c('plant-shops-nurseries', 'visit'),
      c('farms-farm-stands', 'visit', 'popups'),
      c('bike-shops', 'visit'),
      c('shoe-stores', 'visit', 'online'),
      c('formal-occasion-wear', 'visit'),
      c('swimwear-activewear', 'online'),
      c('tailoring-alterations', 'visit'),
      c('furniture-decor', 'visit', 'online'),
    ],
  },
  {
    id: 'home',
    label: 'Home and Repair',
    hint: 'Cleaning, laundry, repairs, contractors, moving, yards',
    candidates: [
      c('cleaning-services'),
      c('home-repair-renovation'),
      c('general-contractors'),
      c('plumbing'),
      c('electricians'),
      c('hvac'),
      c('painting-finishing'),
      c('landscaping-outdoor'),
      c('moving-storage'),
      c('interior-design', 'online'),
      c('organizing-staging'),
      c('smart-home-installation'),
      // Ticket 294.
      c('laundry-dry-cleaning', 'visit'),
      // Ticket 313.
      c('roofing'),
      c('pest-control'),
      c('locksmith-security'),
      c('carpentry-woodworking'),
      c('flooring-tile'),
      c('eco-friendly-services'),
      c('composting-recycling'),
    ],
  },
  {
    id: 'events',
    label: 'Events and Parties',
    hint: 'Planning, DJs, venues, rentals, decor',
    candidates: [
      c('event-planning'),
      c('djs-live-music'),
      c('venue-rental', 'visit'),
      c('party-supplies-rentals'),
      c('balloon-floral-design'),
      c('photo-video-booths'),
      c('catering-events-food'),
      c('entertainment-booking', 'online'),
    ],
  },
  {
    id: 'learning',
    label: 'Learning, Kids and Family',
    hint: 'Tutoring, childcare, classes, youth programs',
    candidates: [
      c('academic-tutoring', 'online', 'come_to_them'),
      c('childcare-centers', 'visit'),
      c('after-school-programs', 'visit'),
      c('test-preparation', 'online'),
      c('music-lessons', 'visit'),
      c('art-classes', 'visit', 'popups'),
      c('stem-technology-education', 'visit'),
      c('cooking-classes', 'visit', 'popups'),
      c('nannies-au-pairs', 'come_to_them'),
      c('youth-sports-activities', 'visit'),
      c('college-prep-counseling', 'online'),
      c('colleges-universities', 'visit'),
      c('career-coaching', 'online'),
    ],
  },
  {
    id: 'community',
    label: 'Community and Causes',
    hint: 'Churches, nonprofits, mentoring, culture',
    candidates: [
      c('churches-places-of-worship', 'visit'),
      c('nonprofits-community-orgs'),
      c('after-school-programs'),
      c('mentorship-programs', 'online'),
      c('cultural-organizations'),
      c('support-groups-recovery'),
      c('museums-galleries', 'visit'),
      c('cultural-events-festivals', 'popups'),
      c('urban-farming-community-gardens', 'visit'),
      c('funeral-homes-memorial', 'visit'),
      c('book-clubs-literary-events', 'popups'),
    ],
  },
  {
    id: 'cars_travel',
    label: 'Cars, Travel and Delivery',
    hint: 'Mechanics, detailing, rides, travel, delivery',
    candidates: [
      c('auto-repair-mechanics', 'visit', 'come_to_them'),
      c('car-detailing', 'come_to_them', 'visit'),
      c('auto-body-paint', 'visit'),
      c('car-dealers', 'visit'),
      c('towing-roadside', 'come_to_them'),
      c('car-services-black-cars', 'come_to_them'),
      c('travel-agencies', 'online'),
      c('hotels-stays', 'visit'),
      c('delivery-services', 'come_to_them'),
      c('shuttle-airport-transport', 'come_to_them'),
      c('car-rental', 'visit'),
      c('tire-wheel-services', 'visit'),
      c('freight-logistics'),
    ],
  },
  {
    id: 'pets',
    label: 'Pets',
    hint: 'Grooming, walking, training, vet care, supplies',
    candidates: [
      c('pet-grooming', 'visit', 'come_to_them'),
      c('dog-walking-pet-sitting', 'come_to_them'),
      c('pet-training', 'come_to_them'),
      c('veterinary-care', 'visit'),
      c('pet-supplies-accessories', 'online', 'visit'),
    ],
  },
]

/** How many suggestions show before "More options". */
export const BEST_FIT_COUNT = 4

// ── Search: "Type what you do" ──────────────────────────────────────────────

/**
 * Common words owners use for what they do, mapped to category slugs. Category
 * names already match on their own words ("Dentists" finds dentists), so this
 * only carries words a name doesn't contain.
 */
export const GUIDE_SEARCH_WORDS: Readonly<Record<string, readonly string[]>> = {
  barber: ['barber-shops'],
  haircut: ['barber-shops', 'hair-salons'],
  stylist: ['hair-salons'],
  hairstylist: ['hair-salons'],
  braid: ['braiding-extensions'],
  wig: ['braiding-extensions'],
  sew: ['braiding-extensions', 'tailoring-alterations'],
  loc: ['locs-natural-hair'],
  nail: ['nail-salons-spas'],
  lash: ['lash-brow'],
  brow: ['lash-brow'],
  microblading: ['lash-brow'],
  facial: ['estheticians-skincare'],
  esthetician: ['estheticians-skincare'],
  mua: ['makeup-artists'],
  lawyer: ['law-legal-services'],
  attorney: ['law-legal-services'],
  cpa: ['accounting-tax-preparation'],
  bookkeep: ['accounting-tax-preparation'],
  taxes: ['accounting-tax-preparation'],
  credit: ['credit-repair-financial-coaching'],
  realtor: ['real-estate'],
  notary: ['notary-document-services'],
  consultant: ['business-consulting'],
  llc: ['business-formation-incorporation'],
  wills: ['estate-planning'],
  doctor: ['primary-care-physicians', 'specialty-medicine'],
  therapist: ['mental-health-therapy'],
  counselor: ['mental-health-therapy'],
  counseling: ['mental-health-therapy'],
  trainer: ['personal-trainers', 'pet-training'],
  gym: ['fitness-studios'],
  chiropractor: ['chiropractic-physical-therapy'],
  nutrition: ['nutritionists-dietitians'],
  doula: ['doulas-midwives'],
  midwife: ['doulas-midwives'],
  'food truck': ['food-trucks'],
  caterer: ['catering-events-food'],
  chef: ['meal-prep-delivery', 'catering-events-food'],
  baker: ['bakeries-pastry-shops'],
  cake: ['bakeries-pastry-shops'],
  coffee: ['cafes-coffee'],
  smoothie: ['juice-bars-smoothies'],
  candle: ['candles-home-fragrance'],
  // Bath & Body (ticket 257).
  soap: ['bath-body', 'handmade-artisan-goods'],
  lotion: ['bath-body'],
  'bath bomb': ['bath-body'],
  'body wash': ['bath-body'],
  toiletries: ['bath-body'],
  deodorant: ['bath-body'],
  handmade: ['handmade-artisan-goods'],
  crafts: ['handmade-artisan-goods'],
  boutique: ['clothing-boutiques'],
  clothes: ['clothing-boutiques'],
  shirt: ['streetwear-urban-fashion'],
  tshirt: ['streetwear-urban-fashion'],
  jewelry: ['accessories-jewelry'],
  // "Estheticians & Skincare" already matches on its name; the key is for
  // the makers.
  skincare: ['health-wellness-products'],
  'body butter': ['bath-body'],
  // Ticket 402: what bath and body shops call their products.
  'body oil': ['bath-body'],
  'body scrub': ['bath-body'],
  perfume: ['bath-body'],
  plant: ['plant-shops-nurseries'],
  vintage: ['secondhand-vintage'],
  thrift: ['secondhand-vintage'],
  books: ['bookstores', 'authors-writers'],
  author: ['authors-writers'],
  // Every photo word ("photographer", "photos", "photoshoot") starts with
  // "photo". The general one leads; the order breaks ties.
  photo: [
    'photography',
    'portrait-photography',
    'event-photography',
    'wedding-photography',
    'commercial-photography',
    'real-estate-photography',
  ],
  'photo booth': ['photo-video-booths'],
  video: ['videography-film'],
  videographer: ['videography-film'],
  designer: ['graphic-design', 'interior-design', 'web-app-design'],
  logo: ['graphic-design'],
  artist: ['visual-art-illustration'],
  painter: ['visual-art-illustration', 'painting-finishing'],
  musician: ['musicians-singers', 'music-recording', 'djs-live-music'],
  // Ticket 326.
  singer: ['musicians-singers'],
  rapper: ['musicians-singers'],
  choreographer: ['dancers-choreographers'],
  // Not a lone "studio": dance, tattoo and yoga studios win on their names.
  'recording studio': ['music-recording'],
  'sound engineer': ['music-recording'],
  'audio engineer': ['music-recording'],
  podcast: ['content-creation-reels'],
  influencer: ['influencer-marketing', 'content-creation-reels'],
  marketing: ['brand-strategy', 'social-media-management'],
  website: ['web-app-design'],
  developer: ['software-development'],
  'software engineer': ['software-development'],
  app: ['software-development'],
  it: ['it-support-managed-services'],
  computer: ['it-support-managed-services'],
  cleaner: ['cleaning-services'],
  maid: ['cleaning-services'],
  handyman: ['home-repair-renovation'],
  // Ticket 294.
  laundry: ['laundry-dry-cleaning'],
  laundromat: ['laundry-dry-cleaning'],
  'dry cleaner': ['laundry-dry-cleaning'],
  'dry cleaning': ['laundry-dry-cleaning'],
  'home organizer': ['organizing-staging'],
  closet: ['organizing-staging', 'home-repair-renovation'],
  'tv mounting': ['smart-home-installation'],
  landscaping: ['landscaping-outdoor'],
  contractor: ['general-contractors'],
  plumber: ['plumbing'],
  electrician: ['electricians'],
  lawn: ['landscaping-outdoor'],
  movers: ['moving-storage'],
  dj: ['djs-live-music'],
  planner: ['event-planning'],
  wedding: ['event-planning', 'wedding-photography'],
  party: ['party-supplies-rentals', 'event-planning'],
  balloon: ['balloon-floral-design'],
  florist: ['balloon-floral-design'],
  flowers: ['balloon-floral-design'],
  venue: ['venue-rental'],
  tutor: ['academic-tutoring'],
  daycare: ['childcare-centers'],
  nanny: ['nannies-au-pairs'],
  coach: ['career-coaching', 'personal-trainers', 'youth-sports-activities'],
  church: ['churches-places-of-worship'],
  ministry: ['churches-places-of-worship'],
  nonprofit: ['nonprofits-community-orgs'],
  charity: ['nonprofits-community-orgs'],
  mentor: ['mentorship-programs'],
  mechanic: ['auto-repair-mechanics'],
  detail: ['car-detailing'],
  tow: ['towing-roadside'],
  driver: ['car-services-black-cars'],
  limo: ['car-services-black-cars'],
  courier: ['delivery-services'],
  trucking: ['freight-logistics'],
  groomer: ['pet-grooming'],
  dog: ['dog-walking-pet-sitting', 'pet-grooming', 'pet-training'],
  vet: ['veterinary-care'],
  farm: ['farms-farm-stands', 'urban-farming-community-gardens'],
  farmer: ['farms-farm-stands'],
  produce: ['farms-farm-stands', 'grocery-markets'],
  ranch: ['farms-farm-stands'],
  csa: ['farms-farm-stands'],
  grocery: ['grocery-markets'],
  grocer: ['grocery-markets'],
  supermarket: ['grocery-markets'],
  bank: ['banks-credit-unions'],
  'ice cream': ['ice-cream-desserts'],
  creamery: ['ice-cream-desserts'],
  custard: ['ice-cream-desserts'],
  'beauty supply': ['beauty-supply'],
  hotel: ['hotels-stays'],
  'bed breakfast': ['hotels-stays'], // "and" is a stop word
  inn: ['hotels-stays'],
  dealership: ['car-dealers'],
  'car dealer': ['car-dealers'],
  bike: ['bike-shops'],
  bicycle: ['bike-shops'],
  'cooking class': ['cooking-classes'],
  'cooking school': ['cooking-classes'],
  pharmacy: ['pharmacies'],
  pharmacist: ['pharmacies'],
  'credit union': ['banks-credit-unions'],
  // A banker or advisor is a person, so they list as a Professional, not a bank
  // [Decision - founder, 2026-10-08].
  banker: ['financial-planning-wealth'],
  'financial advisor': ['financial-planning-wealth'],
  'financial planner': ['financial-planning-wealth'],
  'loan officer': ['mortgage-lending'],
  // "Community Gardens" matches on its name.
  garden: ['landscaping-outdoor'],
  staffing: ['temp-contract-staffing'],
  recruiter: ['executive-search', 'temp-contract-staffing'],
  resume: ['career-coaching'],
  // New subcategories (ticket 313).
  wine: ['wine-beer-spirits'],
  beer: ['wine-beer-spirits'],
  brewer: ['wine-beer-spirits'],
  liquor: ['wine-beer-spirits'],
  distillery: ['wine-beer-spirits'],
  tattoo: ['tattoo-piercing'],
  piercer: ['tattoo-piercing'],
  // Ticket 326: a dancer is a Creator first; the studio still shows.
  dancer: ['dancers-choreographers', 'dance-studios'],
  ballet: ['dance-studios'],
  karate: ['martial-arts-boxing'],
  taekwondo: ['martial-arts-boxing'],
  'jiu jitsu': ['martial-arts-boxing'],
  mma: ['martial-arts-boxing'],
  'self defense': ['martial-arts-boxing'],
  caregiver: ['home-health-senior-care'],
  'home care': ['home-health-senior-care'],
  'senior care': ['home-health-senior-care'],
  mortuary: ['funeral-homes-memorial'],
  mortician: ['funeral-homes-memorial'],
  cremation: ['funeral-homes-memorial'],
  roofer: ['roofing'],
  exterminator: ['pest-control'],
  termite: ['pest-control'],
  'security camera': ['locksmith-security'],
  coworking: ['coworking-office-space'],
  'shared office': ['coworking-office-space'],
  // Ticket 511. Not a lone "engineer": sound and software engineers mean other
  // work. "Engineers" still matches on the name.
  architect: ['architects-engineers'],
  architecture: ['architects-engineers'],
  surveyor: ['architects-engineers'],
  wholesale: ['business-supplies-wholesale'],
  wholesaler: ['business-supplies-wholesale'],
  distributor: ['business-supplies-wholesale'],
  'office supplies': ['business-supplies-wholesale'],
  newspaper: ['news-media-outlets'],
  magazine: ['news-media-outlets'],
  radio: ['news-media-outlets'],
  printer: ['printing-signage'],
  'print shop': ['printing-signage'],
  signs: ['printing-signage'],
  banner: ['printing-signage'],
}

/** Tie order for a slug no search word named. */
const NO_ORDER = 1000

/** Words that never narrow a search ("I make candles" is just "candles"). */
const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'the',
  'i',
  'im',
  'my',
  'we',
  'our',
  'of',
  'for',
  'to',
  'in',
  'on',
  'at',
  'do',
  'own',
  'run',
  'make',
  'sell',
  'business',
  'services',
  'service',
  // "For the whole family" would match the start of "wholesale" (ticket 511).
  'whole',
])

function normalize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((t) => t.length > 0 && !STOP_WORDS.has(t))
}

/** The same word, or its plural. */
function wordExact(queryWord: string, word: string): boolean {
  return queryWord === word || queryWord === `${word}s` || queryWord === `${word}es`
}

/**
 * One query word matches one key or name word: exactly, as a plural
 * ("barbers", "lashes"), as a longer form of a 4+ letter word ("braiding"), or
 * as the start of one while typing ("barb"). Three-letter words never match as
 * a prefix, so "app" doesn't find "apparel".
 */
function wordMatches(queryWord: string, word: string): boolean {
  if (wordExact(queryWord, word)) return true
  if (word.length >= 4 && queryWord.startsWith(word)) return true
  return queryWord.length >= 4 && word.startsWith(queryWord)
}

/**
 * Subcategories that match what the owner typed, best first. A listing is
 * filed on a subcategory, never on a group (ticket 313), so groups never come
 * back. On a tie the slug listed first under a matching search word wins (the
 * general one: General Photography before Commercial), then A to Z. Empty for
 * a blank query.
 */
export function searchGuide(
  query: string,
  categories: readonly GuideCategory[],
  limit = 6
): GuideCategory[] {
  const words = normalize(query)
  if (words.length === 0) return []
  const bySlug = new Map(categories.map((cat) => [cat.slug, cat]))
  const scores = new Map<string, number>()
  const order = new Map<string, number>()
  const bump = (slug: string, by: number) => scores.set(slug, (scores.get(slug) ?? 0) + by)

  for (const [key, slugs] of Object.entries(GUIDE_SEARCH_WORDS)) {
    const keyWords = key.split(' ')
    const hit = keyWords.every((kw) => words.some((w) => wordMatches(w, kw)))
    // An exact word beats a longer or partial one, so "banker" finds the
    // banker key ahead of the bank key it also starts with.
    const exact = keyWords.every((kw) => words.some((w) => wordExact(w, kw)))
    if (!hit) continue
    slugs.forEach((slug, i) => {
      bump(slug, 2 + keyWords.length + (exact ? 1 : 0))
      order.set(slug, Math.min(order.get(slug) ?? i, i))
    })
  }

  for (const cat of categories) {
    const nameWords = normalize(cat.name)
    const hits = words.filter((w) => w.length >= 3 && nameWords.some((nw) => wordMatches(w, nw)))
    if (hits.length > 0) bump(cat.slug, hits.length)
  }

  return [...scores.entries()]
    .map(([slug, score]) => ({ cat: bySlug.get(slug), score }))
    .filter(
      (r): r is { cat: GuideCategory; score: number } =>
        r.cat !== undefined && r.cat.parent_id !== null
    )
    .sort(
      (a, b) =>
        b.score - a.score ||
        (order.get(a.cat.slug) ?? NO_ORDER) - (order.get(b.cat.slug) ?? NO_ORDER) ||
        a.cat.name.localeCompare(b.cat.name)
    )
    .slice(0, limit)
    .map((r) => r.cat)
}

// ── Question 3: which fits best ─────────────────────────────────────────────

export function findAnswer(id: string | null | undefined): GuideAnswer | undefined {
  return GUIDE_ANSWERS.find((a) => a.id === id)
}

export function findWhere(id: string | null | undefined): GuideWhere | undefined {
  return GUIDE_WHERE.find((w) => w.id === id)
}

/**
 * The answer's categories that exist in the live tree, the ones that fit
 * `where` first, otherwise in the order written above. `best` is what shows
 * up front; `more` sits behind "More options".
 */
export function suggestCategories(
  answer: GuideAnswer,
  where: GuideWhereId | null,
  categories: readonly GuideCategory[]
): { best: GuideCategory[]; more: GuideCategory[] } {
  const bySlug = new Map(categories.map((cat) => [cat.slug, cat]))
  const present = answer.candidates.filter((cand) => bySlug.has(cand.slug))
  const ranked = where
    ? [
        ...present.filter((cand) => cand.fits?.includes(where)),
        ...present.filter((cand) => !cand.fits?.includes(where)),
      ]
    : present
  const cats = ranked.map((cand) => bySlug.get(cand.slug) as GuideCategory)
  return { best: cats.slice(0, BEST_FIT_COUNT), more: cats.slice(BEST_FIT_COUNT) }
}

function topParent(category: GuideCategory, categories: readonly GuideCategory[]): GuideCategory {
  if (!category.parent_id) return category
  return categories.find((cat) => cat.id === category.parent_id) ?? category
}

/**
 * The listing type to suggest, most specific reason first:
 *
 *   1. Pop-ups and markets  → Vendor
 *   2. a category the discover Type chips map (Food → Restaurant, Legal →
 *      Professional, Photography → Creative), so the guide and the directory
 *      agree on what a listing is
 *   3. "Things I make or sell" → Vendor
 *   4. "I Come to Them", or a bank that is online only → Service Provider
 *      (a bank with a branch is a Business, not a Professional
 *      [Decision - founder, 2026-10-08])
 *   5. otherwise Business
 */
export function suggestEntityType(
  category: GuideCategory,
  categories: readonly GuideCategory[],
  answer?: GuideAnswer,
  where?: GuideWhereId | null
): GuideEntityType {
  if (where === 'popups') return 'vendor'
  const parentSlug = topParent(category, categories).slug
  for (const type of ['restaurant', 'professional', 'creative'] as const) {
    if (
      TYPE_CATEGORY_SLUGS[type]?.includes(parentSlug) &&
      !typeExcludedSlugs(type).includes(category.slug)
    ) {
      return type
    }
  }
  if (answer?.leansVendor) return 'vendor'
  if (where === 'come_to_them') return 'service_provider'
  if (where === 'online' && category.slug === 'banks-credit-unions') return 'service_provider'
  return 'business'
}

export interface GuidePick {
  entityType: GuideEntityType
  /** Fills the Category select. */
  parentCategoryId: string
  /** Fills the Subcategory select. Empty when a parent with children was picked. */
  categoryId: string
  /** Null when the owner searched instead of answering "Where". */
  locationType: LocationType | null
  categoryName: string
  /** The "Why we suggested this" line. */
  reason: string
}

/** Everything the form needs once the owner picks a suggestion. */
export function buildGuidePick(
  category: GuideCategory,
  categories: readonly GuideCategory[],
  from: { answer?: GuideAnswer; where?: GuideWhereId | null; query?: string }
): GuidePick {
  const hasChildren = categories.some((cat) => cat.parent_id === category.id)
  const parentCategoryId = category.parent_id ?? category.id
  const categoryId = category.parent_id ? category.id : hasChildren ? '' : category.id
  const where = findWhere(from.where)
  const entityType = suggestEntityType(category, categories, from.answer, from.where)

  const said = [from.answer?.label, where?.label].filter(Boolean)
  const because =
    said.length > 0
      ? `You said ${said.map((s) => `"${s}"`).join(' and ')}.`
      : from.query?.trim()
        ? `You typed "${from.query.trim()}".`
        : ''
  const typeLine =
    from.where === 'popups'
      ? 'Pop-up and market sellers usually list as a Vendor.'
      : `${category.name} usually list as a ${GUIDE_TYPE_LABELS[entityType]}.`

  return {
    entityType,
    parentCategoryId,
    categoryId,
    locationType: where?.locationType ?? null,
    categoryName: category.name,
    reason: [because, typeLine].filter(Boolean).join(' '),
  }
}
