// Ticket 218: Shop My List's fixed copy in one place, so the copy-rule test
// can read it (Title Case headings, buttons and labels, no em dashes and none
// of the banned words). Cue never buys anything: no line here says it did.

export const LIST_COPY = {
  crumb: 'Shop My List',
  title: 'Your List, by Where You’ll Buy It',
  checking: 'Cue is checking your list, one item at a time.',
  progress: (k: number, n: number) => `${k} of ${n} checked`,
  myStores: (names: string) => `My Stores: ${names}`,
  editList: 'Edit List',
  checkAgain: 'Check My List Again',
  storesChanged: 'Your stores changed since this check.',
  aiNote: 'Cue uses AI to read your list and can get things wrong. Items come from our listings.',
  showing: 'Showing Stores For',
} as const

export const GROUP_COPY = {
  stores: 'In Your Stores',
  ships: 'Ships to You',
  near: 'Near You',
  open: 'We Don’t Have These Yet',
} as const

export const ITEM_COPY = {
  forLine: (line: string) => `For “${line}”`,
  stockNote: 'Stock lists come from the brand and can be out of date.',
  notThere: 'Tell Us It’s Not There',
  sending: 'Sending…',
  reportFailed: 'That didn’t send. Please try again.',
  directions: 'Directions',
  swap: 'Swap',
  swapLabel: (line: string) => `Swap the Item for ${line}`,
  option: 'Option',
  addToCart: 'Add to Cart',
  adding: 'Adding…',
  inCart: 'In Your Cart',
  addAll: (n: number) => `Add ${n} to Cart`,
  addedAll: (n: number) => `Added ${n} ${n === 1 ? 'item' : 'items'} to your cart.`,
  someFailed: 'Some items could not be added. Try those one at a time.',
  failed: 'Something went wrong. Please try again.',
  lowered: (n: number) => `Added what is left. You have ${n} in your cart.`,
  subtotal: 'Subtotal',
  viewCart: 'View Cart',
  seePrice: 'See price in shop',
  pickupFrom: (shop: string) => `Pickup at ${shop}`,
  visitShop: 'Visit Shop',
  pickupAtShop: 'Pickup at the Shop',
} as const

export const OPEN_COPY = {
  skip: 'Skip This One',
  skipped: 'Skipped for now.',
  noMatch: 'We don’t have this one yet.',
  noMatchNote: 'Cue shows items from our listings.',
  remove: 'Remove from List',
  notHere: 'We have it, just not at your stores or near you yet.',
  seeWhere: 'See Where to Buy',
  pickStores: 'Pick Stores',
  showMore: (n: number) => `Show ${n} More`,
} as const

export const LIST_STATES = {
  emptyTitle: 'Your List Is Empty',
  emptyBody: 'Write your list on the Shop home, then come back here.',
  emptyAction: 'Write Your List',
  limited: 'Cue is at its limit for today. Your list stays here. Try again tomorrow or browse by department.',
  off: 'Cue is resting right now. Your list stays here. Browse by department instead.',
  error: 'Something went wrong while checking your list. Your list stays here.',
  tryAgain: 'Try Again',
  browse: 'Browse by Department',
  yourList: 'Your List',
} as const
