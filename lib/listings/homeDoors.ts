import { listingKind } from '@/lib/listings/kind'
import {
  businessesCategoryIds,
  creatorTabCategoryIds,
  expandTypeCategoryIds,
  listingMatchesType,
  type CategoryNode,
  type TypeMatchable,
} from '@/lib/listings/type-shortcuts'

/**
 * The numbers on the home page doors and category tiles (tickets 322, 326).
 * Each number is counted the way the page behind it searches, so a door never
 * promises more or fewer pages than the click shows.
 *
 * [Decision — founder, 2026-12-06] "make sure the avenue cards on the home
 * page also resolve to the proper place".
 *
 * - Brick & Mortar, Products & Services: the Businesses tab with a How You
 *   Get It filter (lib/listings/facets.ts BUSINESSES_TAB_TYPE: matched by
 *   category, never a Creators-tab category; lib/listings/query.ts offTab:
 *   business kinds only).
 * - Professionals: the Businesses tab with the Professionals chip, minus any
 *   Creators-tab page the chip would match (offTab).
 * - Creatives: the Creators tab (`creator` pages plus every craft category).
 * - Events: the Events tab.
 */

export type DoorRow = TypeMatchable

export interface DoorCounts {
  brick: number
  products: number
  professionals: number
  creatives: number
  events: number
}

export interface CategoryTileNode extends CategoryNode {
  name: string
  is_active: boolean
}

export interface CategoryTileCount {
  name: string
  slug: string
  count: number
}

function tabSets(categories: readonly CategoryNode[]) {
  const creatorIds = new Set(creatorTabCategoryIds(categories))
  const businessIds = new Set(businessesCategoryIds(categories))
  // On the Businesses tab: a business kind, filed under a Businesses
  // category. With no category tree (a failed read) the search falls back to
  // entity_type = 'business', and so does this.
  const onBusinesses = (row: DoorRow): boolean =>
    listingKind(row.entity_type) === 'business' &&
    (businessIds.size > 0
      ? !!row.category_id && businessIds.has(row.category_id)
      : row.entity_type === 'business')
  // On the Creators tab: a `creator` page or anything under a craft category,
  // except events and jobs (lib/listings/query.ts offTab: they have their own
  // tab, and jobs are closed).
  const onCreators = (row: DoorRow): boolean => {
    const kind = listingKind(row.entity_type)
    return kind !== 'event' && kind !== 'job' && listingMatchesType('creator', row, creatorIds)
  }
  return { creatorIds, onBusinesses, onCreators }
}

export function homeDoorCounts(
  rows: readonly DoorRow[],
  categories: readonly CategoryNode[],
  doors: { brick: readonly string[]; products: readonly string[] }
): DoorCounts {
  const { creatorIds, onBusinesses, onCreators } = tabSets(categories)
  const withHow = (values: readonly string[]) =>
    rows.filter((row) => onBusinesses(row) && !!row.location_type && values.includes(row.location_type))
      .length
  const professionalIds = new Set(expandTypeCategoryIds('professional', categories))
  return {
    // The two doors overlap on `hybrid` (a storefront that also ships), as
    // the filter does.
    brick: withHow(doors.brick),
    products: withHow(doors.products),
    professionals: rows.filter(
      (row) =>
        listingMatchesType('professional', row, professionalIds) &&
        listingKind(row.entity_type) === 'business' &&
        !(row.category_id && creatorIds.has(row.category_id))
    ).length,
    creatives: rows.filter(onCreators).length,
    events: rows.filter((row) => row.entity_type === 'event').length,
  }
}

/**
 * The home category tiles. A tile links to `/discover?category=<slug>`, which
 * returns the group and its subcategories. Photography & Videography and
 * Creators & Influencers land on the Creators tab (lib/listings/discover-params.ts
 * creatorCategoryLink), so they count every page in the group. Any other
 * group lands on Businesses, so it counts only what Businesses shows: its
 * craft subcategories (Graphic Design, Authors & Writers…) live on Creators.
 */
export function homeCategoryTiles(
  rows: readonly DoorRow[],
  categories: readonly CategoryTileNode[]
): CategoryTileCount[] {
  const { creatorIds, onBusinesses, onCreators } = tabSets(categories)
  const childrenOf = new Map<string, string[]>()
  for (const c of categories) {
    if (c.parent_id) childrenOf.set(c.parent_id, [...(childrenOf.get(c.parent_id) ?? []), c.id])
  }
  return categories
    .filter((c) => c.parent_id === null && c.is_active)
    .map((c) => {
      const ids = new Set([c.id, ...(childrenOf.get(c.id) ?? [])])
      const onTab = creatorIds.has(c.id) ? onCreators : onBusinesses
      return {
        name: c.name,
        slug: c.slug,
        count: rows.filter((row) => !!row.category_id && ids.has(row.category_id) && onTab(row))
          .length,
      }
    })
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count)
}
