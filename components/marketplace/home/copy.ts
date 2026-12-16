// Ticket 215: the Shop home's fixed copy in one place, so the copy-rule test
// can read it (Title Case headings, no em dashes or parentheses, none of the
// banned words).

export const FEATURED_BAND = {
  eyebrow: 'This Week in the Shop',
  title: 'Black-Owned, Starting with Dinner',
  body: 'Sauces, spices and pantry goods, then clothes, beauty and home.',
  primary: 'Shop Grocery & Pantry',
  secondary: 'See New Arrivals',
} as const

export const SHOPS_ROW = {
  title: 'Shops to Know',
  more: 'See More Shops',
} as const

export const AT_STORES_ROW = {
  title: 'At Stores Near You',
  note: "Brands we list but don't sell here. Pick your stores to see where.",
} as const

// Track 3 (C base, B on top, founder 2026-12-15).
export const DEPARTMENTS_ROW = {
  title: 'Shop by Department',
} as const

export const NEW_ROW = {
  title: 'New in the Shop',
} as const

export const NEAR_YOU = {
  eyebrow: 'Shop Near You',
  title: 'Find Black-Owned Near You',
  body: 'Pick the stores you shop at and we show which brands they carry. Or open the map to find shops, farms and markets wherever you are.',
  stores: 'Pick Your Stores',
  map: 'Open the Map',
} as const

export const MAKERS_ROW = {
  title: 'Makers by City',
  note: 'Shop what is made in your city.',
  invite: 'Make Things in Your City?',
  inviteBody: 'List your business for free and open a shop.',
  inviteCta: 'List Your Business',
} as const

export const LOAD_ERROR = {
  title: "We Couldn't Load This Just Now",
  body: 'Give it a moment, then try again.',
  retry: 'Try Again',
} as const
