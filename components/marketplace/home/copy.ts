// Ticket 215: the Shop home's fixed copy in one place, so the copy-rule test
// can read it (Title Case headings, no em dashes or parentheses, none of the
// banned words).

// Ticket 404 (round 8b "B, Mapped", founder 2026-12-18).
export const LIST_CARD = {
  title: 'Paste Your List.',
  titleNoCue: 'Your List',
  label: "What's on Your List?",
  shop: 'Shop My List',
  yourLists: (n: number) => `Your Lists · ${n}`,
  chat: 'Chat With Cue Instead',
} as const

export const FOUND_ROW = {
  title: 'Found This Week',
  visit: 'Visit Shop',
  previous: 'Previous Shop',
  next: 'Next Shop',
  slide: (i: number, n: number) => `${i} of ${n}`,
  sideTitle: 'In the Shop Now',
} as const

export const KEEP_SHOPPING = {
  title: 'Keep Shopping',
} as const

export const NO_PHOTO = 'No Photo Yet'

export const SHOPS_ROW = {
  title: 'Shops to Know',
  more: 'See More Shops',
} as const

export const AT_STORES_ROW = {
  title: 'At Stores Near You',
  note: "Brands we list but don't sell here. Pick your stores to see where.",
} as const

// Track 3 (C base, B on top, founder 2026-12-15).
export const NEW_ROW = {
  title: 'New in the Shop',
} as const

// Ticket 405: Find It Near You. Replaces Track 3's Shop Near You.
export const FIND_NEAR = {
  eyebrow: 'Shop Near You',
  title: 'Find It Near You',
  /** Chips measured from the shopper's stores. */
  chipsYours: 'Stocked Near You:',
  /** No stores picked: the newest rows anywhere, and the label says so. */
  chipsAnywhere: 'Stocked in Stores:',
  anywhereNote: 'Pick your stores to see what is on their shelves near you.',
  showing: 'Showing Stores For',
  yourStore: 'Your Store',
  directions: 'Directions',
  notThere: 'Tell Us It’s Not There',
  sending: 'Sending…',
  failed: 'We couldn’t send that. Try again.',
  shipsTitle: 'Ships to You',
  addToCart: 'Add to Cart',
  adding: 'Adding…',
  added: 'Added',
  addFailed: 'We couldn’t add that. Try again.',
  chooseOptions: 'Choose Options',
  emptyTitle: 'No Stock Lists Near You Yet.',
  emptyBody: 'Pick the stores you shop at and we show what they carry. Know a store we should list? Tell us.',
  stores: 'Pick Your Stores',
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
