// =============================================================================
// The grid relevance eval set (ticket 317)
// =============================================================================
// What the /search and /discover grid should put at the top for the words
// people type. scripts/eval/grid-relevance.ts runs each one through
// queryListings against a real database (staging by default) and reports the
// pass rate. [Decision — founder, 2026-12-03] Best match first.
//
// A case passes when:
//   * `expect`: one of the top 3 results is filed in one of these categories,
//     either as its own category or as its parent (so a parent slug such as
//     photography-videography covers every subcategory under it)
//   * `first`: this exact business is the first result
//
// The slugs are the ones ticket 313 sets up (funeral-homes-memorial,
// doulas-midwives, tattoo-piercing...). A database without 313's migration
// fails those cases: that is the gap the two tickets close.
//
// The five `first` names are real staging listings (read 2026-12-03). If one
// is renamed or removed, swap in another.
// =============================================================================

export interface GridRelevanceCase {
  query: string
  /** One of the top 3 is in one of these categories (own or parent slug). */
  expect?: readonly string[]
  /** This business name is the first result. */
  first?: string
}

export const GRID_RELEVANCE_EVALS: readonly GridRelevanceCase[] = [
  // ── The founder's list ────────────────────────────────────────────────────
  { query: 'barber', expect: ['barber-shops'] },
  { query: 'braids', expect: ['braiding-extensions'] },
  { query: 'soul food', expect: ['restaurants'] },
  { query: 'lawyer', expect: ['law-legal-services'] },
  { query: 'CPA', expect: ['accounting-tax-preparation'] },
  { query: 'photographer', expect: ['photography-videography'] },
  { query: 'wedding videographer', expect: ['photography-videography'] },
  { query: 'plumber near me', expect: ['plumbing'] },
  { query: 'dentist', expect: ['dentists'] },
  { query: 'daycare', expect: ['childcare-centers'] },
  { query: 'food truck', expect: ['food-trucks'] },
  { query: 'cafe', expect: ['cafes-coffee'] },
  { query: 'black owned coffee atlanta', expect: ['cafes-coffee'] },
  { query: 'funeral home', expect: ['funeral-homes-memorial'] },
  { query: 'doula', expect: ['doulas-midwives'] },
  { query: 'bookstore', expect: ['bookstores'] },
  { query: 'laundromat', expect: ['laundry-dry-cleaning'] },
  { query: 'therapist', expect: ['mental-health-therapy'] },
  { query: 'yoga', expect: ['yoga-pilates'] },
  { query: 'nail salon', expect: ['nail-salons-spas'] },
  { query: 'car detailing', expect: ['car-detailing'] },
  { query: 'realtor', expect: ['real-estate'] },
  { query: 'bank', expect: ['banks-credit-unions'] },
  { query: 'museum', expect: ['museums-galleries'] },
  { query: 'caterer', expect: ['catering-events-food'] },
  { query: 'DJ', expect: ['djs-live-music'] },
  { query: 'florist', expect: ['balloon-floral-design'] },
  { query: 'tattoo', expect: ['tattoo-piercing'] },
  { query: 'roofing', expect: ['roofing'] },
  { query: 'coworking', expect: ['coworking-office-space'] },
  { query: 'architect', expect: ['architects-engineers'] },
  { query: 'wholesale', expect: ['business-supplies-wholesale'] },

  // ── More everyday words, a typo and an accent ─────────────────────────────
  { query: 'hair salon', expect: ['hair-salons'] },
  { query: 'massage', expect: ['massage-therapy'] },
  { query: 'chiropractor', expect: ['chiropractic-physical-therapy'] },
  { query: 'barbr', expect: ['barber-shops'] },
  { query: 'café', expect: ['cafes-coffee'] },

  // ── Exact business names: the business itself comes first ────────────────
  { query: "Baker's Keyboard Lounge", first: "Baker's Keyboard Lounge" },
  { query: 'Atlanta Sound Studios', first: 'Atlanta Sound Studios' },
  { query: 'Atlanta Chiropractic and Rehab', first: 'Atlanta Chiropractic and Rehab' },
  { query: 'Bright Futures Academy Atlanta', first: 'Bright Futures Academy Atlanta' },
  { query: 'Atlanta Influences Everything', first: 'Atlanta Influences Everything' },
]
