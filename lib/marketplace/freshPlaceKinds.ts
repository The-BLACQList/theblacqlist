// Track 3: the directory categories the Fresh Near You page lists, in page
// order. Pure, so tests pin the copy and the links.

export interface FreshPlaceKind {
  /** The directory category slug. */
  category: string
  title: string
}

export const FRESH_PLACES_PER_ROW = 4

export const FRESH_PLACE_KINDS: readonly FreshPlaceKind[] = [
  { category: 'farms-farm-stands', title: 'Farms & Farm Stands' },
  { category: 'grocery-markets', title: 'Grocery Stores & Markets' },
  { category: 'urban-farming-community-gardens', title: 'Urban Farms & Gardens' },
]

export const FRESH_COPY = {
  title: 'Where to Buy Fresh',
  body: "Fresh produce, meat, seafood, eggs and dairy aren't sold online in the Shop. These Black-owned farms, grocers and markets sell them in person.",
  seeMore: 'See More',
  map: 'See on the Map',
  emptyTitle: "We're Still Adding Farms and Markets",
  emptyBody: 'Open the map to find Black-owned businesses near you. Own a farm or market? Listing it is free.',
  emptyMap: 'Open the Map',
  emptyList: 'List Your Business',
  atStoresTitle: 'Fresh Brands at Stores Near You',
} as const

export function freshDiscoverHref(category: string): string {
  return `/discover?category=${encodeURIComponent(category)}`
}

export function freshMapHref(category: string): string {
  return `/map?category=${encodeURIComponent(category)}`
}
