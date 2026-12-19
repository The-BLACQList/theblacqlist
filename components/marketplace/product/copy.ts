// Ticket 217: the product page's fixed copy in one place, so the copy-rule
// test can read it (Title Case on headings, buttons, tabs and labels; no em
// dashes, no parentheses, none of the banned words; no "Black-owned" badge).

export const HERO_COPY = {
  meetMaker: 'Meet the Maker',
  rangeNote: 'Price range from the brand. Stores set their own prices.',
  addToList: 'Add to My List',
  seeWhere: 'See Where to Buy',
  added: 'Added to your list',
  already: 'It’s already on your list.',
  full: 'Your list is full. Take one off to add this.',
  gallery: 'Product Photos',
  showPhoto: (n: number, of: number) => `Show Photo ${n} of ${of}`,
  // Track 3c: swipe, counter and the full-size view.
  photoCount: (n: number, of: number) => `${n} / ${of}`,
  openPhoto: (n: number, of: number) => `Open Photo ${n} of ${of} Full Size`,
  viewer: 'Photo Viewer',
  close: 'Close',
  previous: 'Previous Photo',
  next: 'Next Photo',
} as const

// Track 3c (founder pick "mix of b and c", 2026-12-15): the rows under the
// product and the breadcrumb.
export const PAGE_COPY = {
  crumbs: 'Breadcrumb',
  shop: 'Shop',
  moreFromShop: (shop: string) => `More From ${shop}`,
  visitShop: 'Visit the Shop',
  alsoLike: 'You May Also Like',
  seeDepartment: 'See More',
  about: 'About This Item',
} as const

export const BUY_COPY = {
  heading: 'Buy This Item',
  quantity: 'Quantity',
  less: 'Decrease Quantity',
  more: 'Increase Quantity',
  soldOut: 'Sold Out',
  add: 'Add to Cart',
  adding: 'Adding…',
  buyNow: 'Buy Now',
  viewCart: 'View Cart',
  addedToCart: 'Added to your cart.',
  lowered: (n: number) => `Added what is left. You have ${n} in your cart.`,
  failed: 'Something went wrong. Please try again.',
  soldShipped: (shop: string) => `Sold and shipped by ${shop}`,
  soldBy: (shop: string) => `Sold by ${shop}`,
  pickupAt: (shop: string) => `Pickup at ${shop}`,
  report: 'Report This Listing',
} as const

export const WHERE_COPY = {
  heading: 'Where to Buy',
  intro: 'Stock lists come from the brand and can be out of date.',
  tabsLabel: 'Where to Buy',
  later: 'Live shelf checks from store partners come in a later layer. Until then this list is what the brand tells us.',
  directions: 'Directions',
  notThere: 'Tell Us It’s Not There',
  notThereSending: 'Sending…',
  notThereThanks: 'Thanks for telling us. The brand will see it.',
  notThereFailed: 'We couldn’t send that. Try again.',
  missing: (brand: string) => `Not on ${brand}’s stockist list yet.`,
  askToCarry: (store: string) => `Ask ${store} to Carry It`,
  copied: 'Copied. Paste it in a message to the store.',
  copyFailed: 'We couldn’t copy that here.',
  pickYours: 'Pick Your Stores',
  pickYoursBody: 'Pick the stores you shop at and we’ll show which of them carry it.',
  loadingStores: 'Loading Your Stores…',
  useLocation: 'Use My Location',
  measureBody: 'Share your location, or pick your stores, to see stores within 25 miles.',
  noneNearby: 'No other stores within 25 miles have reported it yet.',
  noStores: 'No stores have been reported for this one yet.',
  suggestStore: 'Suggest a Store',
  pickupRow: 'Pickup at the Shop',
  priceOnSite: 'Price on their site',
  open: 'Open',
  noOnline: 'No online stores have been reported for this one yet.',
  shipsToYou: 'Ships to You',
  instantDownload: 'Instant Download',
  buyHere: 'Buy Here',
  pickupOnlineNote: 'This one is pickup at the shop. See Nearby.',
} as const

export const SUGGEST_STORE_COPY = {
  title: 'Suggest a Store',
  intro: (product: string) => `Tell us a store that carries ${product}.`,
  introAny: 'Tell us a store near you that carries a brand you love.',
  name: 'Store Name',
  where: 'Where Is It',
  whereHint: 'The street, or the city and state.',
  note: 'Note',
  noteHint: 'Optional. Anything we should know.',
  submit: 'Send Suggestion',
  sending: 'Sending…',
  thanksTitle: 'Thanks for the Suggestion',
  thanksBody: 'We pass it to the brand so they can add it.',
  close: 'Close',
} as const

export const UNAVAILABLE_COPY = {
  title: 'This Item Is No Longer Available',
  awayTitle: 'This Shop Is Away Right Now',
  body: (name: string, shop: string) => `${name} from ${shop} can’t be bought right now.`,
  more: (shop: string) => `More from ${shop}`,
  visit: (shop: string) => `Visit ${shop}`,
  browse: 'Browse the Shop',
} as const
