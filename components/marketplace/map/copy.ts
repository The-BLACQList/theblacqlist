// Ticket 406: the product map and store sheet's words. Title Case, "The
// BLACQList", no em dashes or parentheses. The two notes under the map stay in
// sentence case on purpose: they are running sentences, and the stock note is
// an R1 to R7 copy fact.

export const MAP_COPY = {
  region: 'Store Map',
  near: (place: string) => `Near ${place}`,
  change: 'Change',
  pickYours: 'Pick Your Stores',
  rule: 'Map rule: your stores first, then the fewest stops nearby.',
  stock: 'Stock lists come from the brand and can be out of date.',
  unavailable: 'Map Unavailable',
  close: 'Close',
  directions: 'Directions',
  saveStore: 'Save as Your Store',
  saving: 'Saving…',
  yourStore: 'Your Store',
  saveFailed: 'We couldn’t save that. Try again.',
  add: 'Add',
  adding: 'Adding…',
  added: 'Added',
  addFailed: 'We couldn’t add that. Try again.',
  seeWhere: 'See Where to Buy',
  noPhoto: 'No Photo Yet',
} as const
