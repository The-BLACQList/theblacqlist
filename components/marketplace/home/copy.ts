// Ticket 215: the Shop home's fixed copy in one place, so the copy-rule test
// can read it (Title Case headings, no em dashes or parentheses, none of the
// banned words).

export const FEATURED_BAND = {
  eyebrow: 'This Week in the Shop',
  title: 'Black-Owned, Starting with Dinner',
  body: 'Groceries, produce and meat, then clothes, beauty and home.',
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

export const LOAD_ERROR = {
  title: "We Couldn't Load This Just Now",
  body: 'Give it a moment, then try again.',
  retry: 'Try Again',
} as const
