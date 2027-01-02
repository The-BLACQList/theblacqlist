import type { LocationType } from '@/lib/constants/listing'

/**
 * Page sections follow the category (ticket 324, founder pick 3A, 2026-12-06).
 *
 * The full page (chapters layout) used to name its sections the same way for
 * every listing: Visit, then a Menu for restaurants and "What We Offer" for
 * everyone else. Now each of the 26 category groups belongs to one family, and
 * the family decides what the sections are called, the order they come in and
 * which of the three looks is suggested (ticket 325 lets Starter+ owners pick
 * another look; the sections stay the family's).
 *
 * Mixed groups follow the subcategory: a furniture store in Home & Living gets
 * the Shops sections, not the Trades & Home ones (SUBCATEGORY_FAMILY).
 *
 * The Visit section is named for how people get to the business
 * (location_type): Visit, Service Area, Shop Online or Where to Find Us.
 *
 * Sections in the 3A table with no data of their own yet (Order, Book, How It
 * Works, Team, Platforms, Partnerships, Gatherings) stay inside the chapters
 * that already show that data: order links in Visit, the team in Welcome,
 * booking with the services, social links in More. See
 * docs/blacqlist/tickets/324-category-sections.md.
 */

/** The three page looks (ticket 325). Stored in `listings.page_look`. */
export type PageLook = 'cover' | 'split' | 'photo'

export const PAGE_LOOKS: readonly PageLook[] = ['cover', 'split', 'photo']

/** The look names the founder picked (1A, 2026-12-06). */
export const LOOK_NAMES: Record<PageLook, string> = {
  cover: 'Big Cover',
  split: 'Side by Side',
  photo: 'Photo First',
}

/** The middle chapters a family orders. Welcome comes first; Reviews and More last. */
export type MiddleChapter = 'menu' | 'visit' | 'gallery'

export type FamilyKey =
  | 'food'
  | 'shops'
  | 'beauty'
  | 'appointments'
  | 'professionals'
  | 'trades'
  | 'creative'
  | 'events'
  | 'community'
  | 'creators'
  | 'other'

export interface Family {
  key: FamilyKey
  name: string
  /** Category group slugs (top-level `categories` rows) in this family. */
  groups: readonly string[]
  /** The 3A table's sections, word for word, for the docs and the tests. */
  sections: readonly string[]
  /** The order of the middle chapters on the page. */
  order: readonly MiddleChapter[]
  /** The services, menu or products chapter (id `menu`). */
  offer: { nav: string; title: string }
  /** True when the gallery is the work itself: "The Work", not "Gallery". */
  work: boolean
  /** The first chapter, when the family calls it something other than Welcome. */
  welcome?: { nav: string; title: string }
  /** The suggested look; the page shows it until a Starter+ owner picks another. */
  look: PageLook
}

const SERVICES = { nav: 'Services', title: 'Services and Prices' }

export const FAMILIES: readonly Family[] = [
  {
    key: 'food',
    name: 'Food',
    groups: ['food-dining'],
    sections: ['The Menu', 'Visit', 'Order'],
    order: ['menu', 'visit', 'gallery'],
    offer: { nav: 'Menu', title: 'The Menu' },
    work: false,
    look: 'cover',
  },
  {
    key: 'shops',
    name: 'Shops',
    groups: ['retail-gifts', 'fashion-apparel', 'books-publishing', 'agriculture-sustainability'],
    sections: ['What We Sell', 'Visit', 'Shop'],
    order: ['menu', 'visit', 'gallery'],
    offer: { nav: 'Products', title: 'What We Sell' },
    work: false,
    look: 'cover',
  },
  {
    key: 'beauty',
    name: 'Beauty',
    groups: ['beauty-grooming'],
    sections: ['Services and Prices', 'The Work', 'Book', 'Visit'],
    order: ['menu', 'gallery', 'visit'],
    offer: SERVICES,
    work: true,
    look: 'photo',
  },
  {
    key: 'appointments',
    name: 'Appointments',
    groups: [
      'wellness-health',
      'healthcare',
      'pet-services',
      'childcare-family',
      'education-tutoring',
    ],
    sections: ['Services and Prices', 'Book', 'Visit'],
    order: ['menu', 'visit', 'gallery'],
    offer: SERVICES,
    work: false,
    look: 'split',
  },
  {
    key: 'professionals',
    name: 'Professionals',
    groups: [
      'professional-services',
      'legal-financial',
      'technology',
      'social-media-marketing',
      'staffing-workforce',
    ],
    sections: ['Services and Prices', 'How It Works', 'Team', 'Visit'],
    order: ['menu', 'visit', 'gallery'],
    offer: SERVICES,
    work: false,
    look: 'split',
  },
  {
    key: 'trades',
    name: 'Trades & Home',
    groups: ['construction-trades', 'home-living', 'automotive', 'travel-transportation'],
    sections: ['Services and Prices', 'The Work', 'Visit'],
    order: ['menu', 'gallery', 'visit'],
    offer: SERVICES,
    work: true,
    look: 'split',
  },
  {
    key: 'creative',
    name: 'Creative Work',
    groups: ['creative-media', 'arts-culture', 'photography-videography'],
    sections: ['The Work', 'Prices & Booking', 'Visit'],
    order: ['gallery', 'menu', 'visit'],
    offer: { nav: 'Prices', title: 'Prices & Booking' },
    work: true,
    look: 'photo',
  },
  {
    key: 'events',
    name: 'Event Services',
    groups: ['events-entertainment'],
    sections: ['The Work', 'Packages', 'Book'],
    order: ['gallery', 'menu', 'visit'],
    offer: { nav: 'Packages', title: 'Packages' },
    work: true,
    look: 'photo',
  },
  {
    key: 'community',
    name: 'Community',
    groups: ['spiritual-community'],
    sections: ['About', 'Gatherings', 'Visit'],
    order: ['menu', 'visit', 'gallery'],
    offer: { nav: 'Gatherings', title: 'Gatherings' },
    work: false,
    welcome: { nav: 'About', title: 'About' },
    look: 'cover',
  },
  {
    key: 'creators',
    name: 'Creators',
    groups: ['creators-influencers'],
    sections: ['The Work', 'Platforms', 'Partnerships'],
    order: ['gallery', 'menu', 'visit'],
    offer: { nav: 'Partnerships', title: 'Partnerships' },
    work: true,
    look: 'photo',
  },
  {
    key: 'other',
    name: 'Anything Else',
    groups: [],
    sections: ['What We Offer', 'Visit'],
    order: ['menu', 'visit', 'gallery'],
    offer: { nav: 'Offerings', title: 'What We Offer' },
    work: false,
    look: 'cover',
  },
]

const BY_KEY = new Map(FAMILIES.map((f) => [f.key, f]))

export function family(key: FamilyKey): Family {
  return BY_KEY.get(key)!
}

const BY_GROUP = new Map(FAMILIES.flatMap((f) => f.groups.map((g) => [g, f] as const)))

/**
 * Subcategories that sell things, or work differently from the rest of their
 * group. Everything not listed follows its group.
 */
export const SUBCATEGORY_FAMILY: Readonly<Record<string, FamilyKey>> = {
  // Stores inside service groups.
  'furniture-decor': 'shops',
  'beauty-supply': 'shops',
  'pet-supplies-accessories': 'shops',
  'car-dealers': 'shops',
  'grocery-markets': 'shops',
  'wine-beer-spirits': 'shops',
  pharmacies: 'shops',
  'business-supplies-wholesale': 'shops', // ticket 511
  // Services inside Shops groups.
  'composting-recycling': 'trades',
  'eco-friendly-services': 'trades',
  'tailoring-alterations': 'trades',
  'authors-writers': 'creative',
  'self-publishing-services': 'professionals',
  'book-clubs-literary-events': 'community',
  // Stays and rentals: neither a service list nor a body of work.
  'hotels-stays': 'other',
  'car-rental': 'other',
}

/** When the category is unknown, the listing type is the next best hint. */
const TYPE_FAMILY: Readonly<Record<string, FamilyKey>> = {
  restaurant: 'food',
  professional: 'professionals',
  creative: 'creative',
  creator: 'creators',
}

/**
 * The family for a listing. `categorySlug` is the listing's own category (a
 * subcategory since 20261215000000, sometimes still a group); `groupSlug` is
 * that category's parent, when the caller looked it up.
 */
export function familyFor({
  categorySlug,
  groupSlug,
  entityType,
}: {
  categorySlug?: string | null
  groupSlug?: string | null
  entityType?: string | null
}): Family {
  const sub = categorySlug ? SUBCATEGORY_FAMILY[categorySlug] : undefined
  if (sub) return family(sub)
  const group =
    (groupSlug && BY_GROUP.get(groupSlug)) || (categorySlug && BY_GROUP.get(categorySlug))
  if (group) return group
  const byType = entityType ? TYPE_FAMILY[entityType] : undefined
  return family(byType ?? 'other')
}

/** The Visit chapter, named for how people get to the business. */
export interface VisitNames {
  nav: string
  title: string
  /** The button that jumps to the chapter, in the hero and the quick bar. */
  jump: string
  /** The section's name in a list of sections (the editor's sentence). */
  label: string
}

export function visitNames(locationType: LocationType | string | null | undefined): VisitNames {
  switch (locationType) {
    case 'service_area':
      return {
        nav: 'Service Area',
        title: 'Service Area',
        jump: 'See the Service Area',
        label: 'Service Area',
      }
    case 'virtual':
    case 'national':
      return { nav: 'Shop Online', title: 'Shop Online', jump: 'Shop Online', label: 'Shop Online' }
    case 'traveling':
      return {
        nav: 'Find Us',
        title: 'Where to Find Us',
        jump: 'Where to Find Us',
        label: 'Where to Find Us',
      }
    default:
      // physical, hybrid, and rows from before location_type was required.
      return {
        nav: 'Visit',
        title: 'Hours and Location',
        jump: 'Hours and Directions',
        label: 'Visit',
      }
  }
}

/** The gallery chapter's name for this family. */
export function galleryNames(f: Family): { nav: string; title: string } {
  return f.work ? { nav: 'Work', title: 'The Work' } : { nav: 'Gallery', title: 'Gallery' }
}

/**
 * The family's sections in page order, as the owner reads them in the editor:
 * "Your sections come from your category: The Menu, Visit, Gallery."
 */
export function sectionWords(f: Family, locationType?: string | null): string[] {
  const visit = visitNames(locationType).label
  return f.order.map((id) =>
    id === 'menu' ? f.offer.title : id === 'visit' ? visit : galleryNames(f).title
  )
}
