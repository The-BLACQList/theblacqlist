// =============================================================================
// Ticket 323: Discover Quick Bar, the rules with no DOM
// =============================================================================
// Which categories the swipe rows show, in what order, which picks the bar
// already shows (so they get no chip), and the count on All Filters. Kept here
// so the vitest suite can pin them without rendering.
// =============================================================================

import { typeCategorySlugs } from '@/lib/listings/type-shortcuts'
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

/** The Creators & Influencers group, which is the Creators tab, not a Businesses group. */
const CREATOR_GROUP_SLUGS = new Set(typeCategorySlugs('creator'))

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
 * - **Creators:** the Creators & Influencers subcategories in one row.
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

  if (tab === 'creators') {
    const parentIds = new Set(
      categories.filter((c) => CREATOR_GROUP_SLUGS.has(c.slug)).map((c) => c.id)
    )
    const row = categories
      .filter((c) => c.parent_id !== null && parentIds.has(c.parent_id))
      .filter(shows)
      .sort(sort)
    return { row, activeGroup: null, subs: [] }
  }

  const doorSlugs = new Set(typeCategorySlugs(opts.type))
  const row = categories
    .filter((c) => c.parent_id === null && !CREATOR_GROUP_SLUGS.has(c.slug))
    .filter((c) => doorSlugs.size === 0 || doorSlugs.has(c.slug))
    .filter(shows)
    .sort(sort)

  const activeGroup = active
    ? active.parent_id === null
      ? active
      : (categories.find((c) => c.id === active.parent_id) ?? null)
    : null
  const subs = activeGroup
    ? categories.filter((c) => c.parent_id === activeGroup.id).filter(shows).sort(sort)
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
  }
): BarShown {
  const category = opts.categoryOnBar === false ? [] : ['category']
  if (tab === 'businesses')
    return { keys: ['location', 'open_now', 'location_type', ...category], attrs: [] }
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
 * The categories the All Filters tree lists on a tab. Businesses leaves out
 * Creators & Influencers (that is the Creators tab); Creators lists only that
 * group and its subcategories. Events lists every category: an event can sit
 * in any of them.
 */
export function treeCategories<T extends RowCategory>(categories: readonly T[], tab: DiscoverTab): T[] {
  if (tab === 'events') return [...categories]
  const creatorIds = new Set(
    categories.filter((c) => CREATOR_GROUP_SLUGS.has(c.slug)).map((c) => c.id)
  )
  const inCreators = (c: T) => creatorIds.has(c.id) || (c.parent_id !== null && creatorIds.has(c.parent_id))
  return categories.filter((c) => (tab === 'creators' ? inCreators(c) : !inCreators(c)))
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
