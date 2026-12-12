// Ticket 216: a department page's fixed copy in one place, so the copy-rule
// test can read it (Title Case headings, buttons and labels, no em dashes and
// none of the banned words).

export const FILTER_COPY = {
  heading: 'Filters',
  getLegend: 'How You Get It',
  typeLegend: 'Type',
  priceLegend: 'Price',
  sortLabel: 'Sort',
  clear: 'Clear Filters',
  open: 'Filters',
  close: 'Close Filters',
  chipsLabel: 'Active Filters',
  removeChip: 'Remove Filter',
} as const

export const NEAR_COPY = {
  locating: 'Finding You…',
  denied: 'Location is turned off for this site. Turn it on in your browser settings to see what’s near you.',
  unavailable: 'We could not get your location just now. Try Near You again in a moment.',
  unsupported: 'This browser cannot share a location, so Near You can’t work here.',
} as const

export const EMPTY_DEPARTMENT = {
  title: (dept: string) => `Nothing in ${dept} Yet`,
  body: 'Know a brand that belongs here?',
  suggest: 'Suggest a Brand',
  browse: 'Browse Other Departments',
} as const

export const NO_RESULTS = {
  title: 'No Products Match These Filters',
  body: 'Take one off, or start again.',
} as const

export const NO_STORES = {
  title: 'Pick Your Stores',
  body: 'Pick your stores to see Black-owned brands on their shelves.',
  action: 'Pick Stores',
} as const

export const SUGGEST_COPY = {
  title: 'Suggest a Brand',
  intro: (dept: string) => `Tell us about a Black-owned brand that belongs in ${dept}.`,
  introShop: 'Tell us about a Black-owned brand that belongs in the Shop.',
  department: 'Department',
  pickDepartment: 'Pick a Department',
  name: 'Brand Name',
  link: 'Link to the Brand',
  linkHint: 'Their website, shop or social page.',
  note: 'Note',
  noteHint: 'Optional. Anything we should know.',
  submit: 'Send Suggestion',
  sending: 'Sending…',
  thanksTitle: 'Thanks for the Suggestion',
  thanksBody: 'We read each one and reach out to the brand when it fits.',
  close: 'Close',
} as const

export const LOADING_LABEL = 'Loading Products'
