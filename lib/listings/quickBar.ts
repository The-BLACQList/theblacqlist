// =============================================================================
// Ticket 323: Discover Quick Bar, the rules with no DOM
// =============================================================================
// Which categories the swipe rows show, in what order, which picks the bar
// already shows (so they get no chip), and the count on All Filters. Kept here
// so the vitest suite can pin them without rendering.
// =============================================================================

import {
  CREATOR_CRAFT_SLUGS,
  CREATOR_TAB_GROUP_SLUGS,
  isCreatorTabCategory,
  typeCategorySlugs,
} from '@/lib/listings/type-shortcuts'
import { listingKind, tabMeta, type DiscoverTab } from '@/lib/listings/kind'
import { HOW_YOU_GET_IT } from '@/lib/constants/listing'
import { howYouGetItChips } from '@/lib/listings/howYouGetIt'

export interface RowCategory {
  id: string
  name: string
  slug: string
  parent_id: string | null
}

export interface CategoryRows<T extends RowCategory> {
  /** The first swipe row: groups on Businesses, subcategories on Creators. */
  row: T[]
  /** The group the current pick sits in (itself or a parent), on Businesses. */
  activeGroup: T | null
  /** The second row, under an active group: that group's subcategories. */
  subs: T[]
}

/**
 * Whether a category is on the Creators tab (ticket 326), looked up against
 * the list the row was given so a subcategory's parent can be read.
 */
function creatorTabTest<T extends RowCategory>(categories: readonly T[]): (c: T) => boolean {
  const slugOf = new Map(categories.map((c) => [c.id, c.slug]))
  return (c) => isCreatorTabCategory(c.slug, c.parent_id ? slugOf.get(c.parent_id) : null)
}

/** The Creators row's order with no counts to sort by: the founder's craft list, then the rest A to Z. */
const CREATOR_ROW_ORDER: readonly string[] = [
  'photography-videography',
  ...CREATOR_CRAFT_SLUGS,
]

function byCountThenName<T extends RowCategory>(counts: Record<string, number> | undefined) {
  return (a: T, b: T) => {
    if (counts) {
      const d = (counts[b.slug] ?? 0) - (counts[a.slug] ?? 0)
      if (d !== 0) return d
    }
    return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })
  }
}

/**
 * The category swipe rows for a tab.
 *
 * - **Businesses:** every group except Creators & Influencers, busiest first.
 *   A collection that maps to groups (Professionals → its four) narrows the
 *   row to those groups ("Door Narrows the Row"). With a group picked, its
 *   subcategories open in a second row.
 * - **Creators:** the crafts in one row (ticket 326): Photography &
 *   Videography as one pill, each craft subcategory, and the Creators &
 *   Influencers subcategories. With Photography picked, its kinds open in a
 *   second row, as a Businesses group's do.
 * - **Events:** no row.
 *
 * With counts, a category with nothing in it hides unless it is the pick, so a
 * tap never lands on an empty page. Without counts (the RPC failed) every
 * category shows: being able to filter beats a tidy row.
 */
export function categoryRows<T extends RowCategory>(
  categories: readonly T[],
  opts: {
    tab: DiscoverTab
    activeSlug: string | null
    type?: string | null
    counts?: Record<string, number>
  }
): CategoryRows<T> {
  const { tab, activeSlug, counts } = opts
  const sort = byCountThenName<T>(counts)
  const shows = (c: T) => !counts || (counts[c.slug] ?? 0) > 0 || c.slug === activeSlug
  const active = activeSlug ? (categories.find((c) => c.slug === activeSlug) ?? null) : null

  if (tab === 'events') return { row: [], activeGroup: null, subs: [] }

  const onCreators = creatorTabTest(categories)

  if (tab === 'creators') {
    const groups = categories.filter(
      (c) => c.parent_id === null && (CREATOR_TAB_GROUP_SLUGS as readonly string[]).includes(c.slug)
    )
    const groupIds = new Set(groups.map((g) => g.id))
    // A group with kinds of its own (Photography & Videography) is one pill;
    // Creators & Influencers is the tab's own name, so its kinds stand alone.
    const pillGroups = groups.filter((g) => g.slug !== 'creators-influencers')
    const pillGroupIds = new Set(pillGroups.map((g) => g.id))
    const rank = (c: T) => {
      const i = CREATOR_ROW_ORDER.indexOf(c.slug)
      return i === -1 ? CREATOR_ROW_ORDER.length : i
    }
    const row = categories
      .filter(onCreators)
      .filter((c) => !groupIds.has(c.id) || pillGroupIds.has(c.id))
      .filter((c) => !(c.parent_id && pillGroupIds.has(c.parent_id)))
      .filter(shows)
      .sort(counts ? sort : (a, b) => rank(a) - rank(b) || sort(a, b))
    const activeGroup = active
      ? (pillGroups.find((g) => g.id === active.id || g.id === active.parent_id) ?? null)
      : null
    const subs = activeGroup
      ? categories.filter((c) => c.parent_id === activeGroup.id).filter(shows).sort(sort)
      : []
    return { row, activeGroup, subs }
  }

  const doorSlugs = new Set(typeCategorySlugs(opts.type))
  const row = categories
    .filter((c) => c.parent_id === null && !onCreators(c))
    .filter((c) => doorSlugs.size === 0 || doorSlugs.has(c.slug))
    .filter(shows)
    .sort(sort)

  const activeGroup = active
    ? active.parent_id === null
      ? active
      : (categories.find((c) => c.id === active.parent_id) ?? null)
    : null
  // A group's crafts are on the Creators tab (Graphic Design under Creative &
  // Media), so its second row keeps only the rest.
  const subs = activeGroup
    ? categories
        .filter((c) => c.parent_id === activeGroup.id && !onCreators(c))
        .filter(shows)
        .sort(sort)
    : []

  // A picked group the row would not list (an old link into a group outside
  // the door) still shows, first, so it can be seen and cleared.
  if (activeGroup && !row.some((c) => c.id === activeGroup.id)) row.unshift(activeGroup)

  return { row, activeGroup, subs }
}

/** URL keys and attribute values a tab's bar shows as pressed buttons or rows. */
export interface BarShown {
  keys: readonly string[]
  /** Attribute value slugs the bar's menus show (Creators: Niche, Platform). */
  attrs: readonly string[]
}

/**
 * The collection the Businesses bar has a button for (ticket 343, founder
 * 2026-12-09): Professionals, the same `?type=professional` the home door
 * opens. Its partner button, Products & Services, is a How You Get It pick
 * (lib/listings/howYouGetIt.ts PRODUCTS_SERVICES_GROUPS).
 */
export const BAR_COLLECTION_TYPE = 'professional'

/** The attribute groups behind the Creators tab's Niche and Platform menus. */
export const CREATOR_MENU_GROUPS = { niche: 'creator-niche', platform: 'creator-platforms' } as const

const ONLINE_VALUES: readonly string[] =
  HOW_YOU_GET_IT.find((g) => g.id === 'online')?.values ?? []

/**
 * What the bar already shows for a tab, so the chips skip it: a chip shows
 * only what was picked in All Filters or came in with a link (founder pick,
 * "Chips Only for Picks"). Near Me is a pressed button on every tab.
 */
export function barShown(
  tab: DiscoverTab,
  opts: {
    locationTypes: readonly string[]
    creatorAttrSlugs?: readonly string[]
    /**
     * The picked category shows in a swipe row (categoryOnBar). False for a
     * pick the rows cannot show, such as a business category arriving on the
     * Creators tab with an old link: it keeps its chip so it can be cleared.
     */
    categoryOnBar?: boolean
    /**
     * The collection in the URL. Professionals is a button on the Businesses
     * bar (ticket 343), so it gets no chip there; any other collection (an
     * old `?type=restaurant` link) keeps its chip so it can be cleared.
     */
    type?: string | null
  }
): BarShown {
  const category = opts.categoryOnBar === false ? [] : ['category']
  if (tab === 'businesses') {
    const type = opts.type === BAR_COLLECTION_TYPE ? ['type'] : []
    return { keys: ['location', 'open_now', 'location_type', ...category, ...type], attrs: [] }
  }
  if (tab === 'creators')
    return { keys: ['location', 'partners', ...category], attrs: opts.creatorAttrSlugs ?? [] }
  // Events: Online is a button. A location type it does not cover (an old
  // link) keeps its chip, or it could not be seen or cleared.
  const onlineOnly =
    opts.locationTypes.length > 0 && opts.locationTypes.every((v) => ONLINE_VALUES.includes(v))
  return { keys: onlineOnly ? ['location', 'location_type'] : ['location'], attrs: [] }
}

/**
 * True when the swipe rows show the picked category (a group, a subcategory
 * under its group, or a creator kind), so its chip can go. Counts play no
 * part: a pick always shows in its row, whatever its count.
 */
export function categoryOnBar<T extends RowCategory>(
  categories: readonly T[],
  opts: { tab: DiscoverTab; activeSlug: string | null; type?: string | null }
): boolean {
  if (!opts.activeSlug) return false
  const { row, subs } = categoryRows(categories, opts)
  return [...row, ...subs].some((c) => c.slug === opts.activeSlug)
}

/** The value slugs behind the Creators tab's Niche and Platform menus. */
export function creatorMenuSlugs(
  groups: readonly { slug: string; values: readonly { slug: string }[] }[]
): string[] {
  const menus = new Set<string>(Object.values(CREATOR_MENU_GROUPS))
  return groups.filter((g) => menus.has(g.slug)).flatMap((g) => g.values.map((v) => v.slug))
}

/** The URL keys All Filters counts. Same set as FACET_KEYS (useFacetParams). */
export const ALL_FILTER_KEYS = [
  'type',
  'category',
  'city',
  'trust_tier',
  'location_type',
  'ownership',
  'level',
  'price',
  'attrs',
  'open_now',
  'partners',
  'deals',
  'order_on',
  'sold_near',
] as const

/**
 * The number on All Filters: every filter set, each picked value once, How
 * You Get It once per word, Near Me once (lat, lng and radius are one
 * filter). Search words and sort are not filters. The collection a door set
 * (`type`) counts too: it narrows the results.
 */
export function allFiltersCount(
  get: (key: string) => string | null,
  opts: { hasLocation: boolean; hideCity?: boolean }
): number {
  const multi = new Set<string>(['price', 'attrs', 'level', 'order_on'])
  let n = 0
  for (const key of ALL_FILTER_KEYS) {
    if (key === 'city' && opts.hideCity) continue
    const raw = get(key)
    if (!raw) continue
    const values = raw.split(',').filter(Boolean)
    if (key === 'location_type') n += howYouGetItChips(values).length
    else if (multi.has(key)) n += values.length
    else n += 1
  }
  return n + (opts.hasLocation ? 1 : 0)
}

/** "312 Results", "1 Result"; Events reads "23 Upcoming" (past events drop off nightly). */
export function resultsLabel(total: number, tab?: DiscoverTab): string {
  const n = total.toLocaleString('en-US')
  if (tab === 'events') return `${n} Upcoming`
  return total === 1 ? '1 Result' : `${n} Results`
}

/**
 * The count on the new Discover (ticket 437) names what is counted:
 * "765 Businesses" at the left of the line, the sort at the right.
 */
export function tabCountLabel(total: number, tab: DiscoverTab = 'businesses'): string {
  if (tab === 'events') return resultsLabel(total, tab)
  const word = tab === 'creators' ? 'Creator' : 'Business'
  if (total === 1) return `1 ${word}`
  return `${total.toLocaleString('en-US')} ${tab === 'creators' ? 'Creators' : 'Businesses'}`
}

/**
 * The categories the All Filters tree lists on a tab. Businesses leaves out
 * every Creators category (ticket 326); Creators lists only those. A craft
 * whose group stays on Businesses (Graphic Design under Creative & Media) is
 * lifted to the top of the Creators tree, since its group is not there.
 * Events lists every category: an event can sit in any of them.
 */
export function treeCategories<T extends RowCategory>(categories: readonly T[], tab: DiscoverTab): T[] {
  if (tab === 'events') return [...categories]
  const onCreators = creatorTabTest(categories)
  if (tab !== 'creators') return categories.filter((c) => !onCreators(c))
  const kept = categories.filter(onCreators)
  const keptIds = new Set(kept.map((c) => c.id))
  return kept.map((c) => (c.parent_id && !keptIds.has(c.parent_id) ? { ...c, parent_id: null } : c))
}

/**
 * The attribute groups All Filters shows on a tab. A group scoped to one kind
 * (`applies_to`, e.g. the creator groups) shows on that kind's tab only; an
 * unscoped group shows everywhere. A group with a value already picked always
 * shows, so the pick can be seen and cleared.
 */
export function tabGroups<
  G extends { applies_to?: readonly string[] | null; values: readonly { slug: string }[] },
>(groups: readonly G[], tab: DiscoverTab, selectedAttrSlugs: readonly string[]): G[] {
  const kind = tabMeta(tab).kind
  return groups.filter((g) => {
    if (g.values.some((v) => selectedAttrSlugs.includes(v.slug))) return true
    if (!g.applies_to || g.applies_to.length === 0) return true
    return g.applies_to.some((t) => listingKind(t) === kind)
  })
}

/** What the Sort button calls each order. "Relevance" reads as "Best Match" (founder, 313–317). */
export function sortLabel(value: string, label: string): string {
  return value === 'relevance' ? 'Best Match' : label
}
