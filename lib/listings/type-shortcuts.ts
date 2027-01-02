/**
 * What the discover "Type" shortcuts mean.
 *
 * Every imported listing is `entity_type='business'` [Measured — prod SQL,
 * 2026-09-24], so a shortcut that filters on `entity_type` alone returns zero
 * for Restaurants, Services, Professionals and Creatives. The directory already
 * knows what a listing is through its category (149 listings sit under Food &
 * Dining) and through where it operates. So a shortcut matches a listing when:
 *
 *   - its own `entity_type` is the type (kept, so a real `restaurant` row still
 *     matches), OR
 *   - its category is one of the mapped parents, or a child of one, OR
 *   - its `location_type` is one of the mapped location types.
 *
 * [Decision — founder, 2026-09-24] "Type shortcuts map to categories."
 *
 * This file is the ONE place the mapping lives. The SQL functions take the
 * resolved ids and location types as arguments rather than carrying their own
 * copy, and the homepage avenue counts, the sponsored-placement filter, the
 * legacy fallback query and the sidebar count rollup all read it from here.
 * tests/type-shortcuts.test.ts checks every slug against supabase/seed.sql.
 *
 * Pure and client-safe.
 */

import { PRODUCTS_SERVICES_LOCATION_TYPES } from '@/lib/constants/listing'
import { resolveCategorySlug } from '@/lib/categories/retired'
import type { EntityType, LocationType } from '@/types'

/** Parent category slugs per type. Each parent brings all of its children. */
export const TYPE_CATEGORY_SLUGS: Readonly<Partial<Record<EntityType, readonly string[]>>> = {
  restaurant: ['food-dining'],
  professional: ['professional-services', 'legal-financial', 'healthcare', 'technology'],
  creative: [
    'creative-media',
    'arts-culture',
    'photography-videography',
    'books-publishing',
    'social-media-marketing',
  ],
  // Its own parent (ticket 131), kept apart from Creatives: a creative is
  // someone you commission, a creator is someone you follow or partner with.
  creator: ['creators-influencers'],
}

/**
 * Children a mapped parent does NOT bring along. A grocery store sits under
 * Food & Dining for shoppers browsing categories, but it is not a restaurant,
 * so it stays out of the Restaurants chip.
 *
 * A bank sits under Legal & Financial, but it is a place you visit, not a
 * professional, so it stays out of the Professionals chip. An online-only bank
 * still reaches Services through its `virtual` location type. Individual
 * bankers and financial advisors list under Financial Planning & Wealth and
 * stay in Professionals.
 * [Decision - founder, 2026-10-08] "Banks are a brick and mortar, unless online
 * only. Then they are a service. Bankers or personal people who work in
 * finance go in professionals."
 *
 * Ticket 313 adds two more on the same reasoning: a wine or liquor shop is a
 * store, not a restaurant, and a coworking space is a place you rent, not a
 * professional. Staffing left Professional Services for its own Staffing &
 * Workforce group, so it leaves this chip too.
 *
 * Ticket 511: a wholesaler sells goods, so it stays out of Professionals.
 */
export const TYPE_CATEGORY_EXCLUDED_SLUGS: Readonly<
  Partial<Record<EntityType, readonly string[]>>
> = {
  restaurant: ['grocery-markets', 'wine-beer-spirits'],
  professional: ['banks-credit-unions', 'coworking-office-space', 'business-supplies-wholesale'],
}

/**
 * Location types per type. Services is the same axis as the homepage's
 * Products & Services avenue, so the two read the same constant.
 */
export const TYPE_LOCATION_TYPES: Readonly<Partial<Record<EntityType, readonly LocationType[]>>> = {
  service_provider: PRODUCTS_SERVICES_LOCATION_TYPES,
}

export interface CategoryNode {
  id: string
  slug: string
  parent_id: string | null
}

export interface TypeMatchable {
  entity_type: string
  category_id: string | null
  location_type: string | null
}

export function typeCategorySlugs(type: string | null | undefined): readonly string[] {
  if (!type) return []
  return TYPE_CATEGORY_SLUGS[type as EntityType] ?? []
}

export function typeLocationTypes(type: string | null | undefined): readonly LocationType[] {
  if (!type) return []
  return TYPE_LOCATION_TYPES[type as EntityType] ?? []
}

/** True when the type reaches past its own `entity_type`. */
export function isMappedType(type: string | null | undefined): boolean {
  return typeCategorySlugs(type).length > 0 || typeLocationTypes(type).length > 0
}

export function typeExcludedSlugs(type: string | null | undefined): readonly string[] {
  if (!type) return []
  return TYPE_CATEGORY_EXCLUDED_SLUGS[type as EntityType] ?? []
}

/** The mapped parent category ids plus every child of those parents, minus exclusions. */
export function expandTypeCategoryIds(
  type: string | null | undefined,
  categories: readonly CategoryNode[]
): string[] {
  const slugs = new Set(typeCategorySlugs(type))
  if (slugs.size === 0) return []
  const excluded = new Set(typeExcludedSlugs(type))
  const parentIds = new Set(categories.filter((c) => slugs.has(c.slug)).map((c) => c.id))
  return categories
    .filter((c) => parentIds.has(c.id) || (c.parent_id !== null && parentIds.has(c.parent_id)))
    .filter((c) => !excluded.has(c.slug))
    .map((c) => c.id)
}

/**
 * The Creators tab (ticket 326): people who make work. Photographers,
 * designers, artists, musicians, dancers, writers and content makers, plus the
 * Creators & Influencers group. A craft page keeps its own `entity_type`
 * (usually `business`); its category is what puts it on Creators.
 *
 * [Decision — founder, 2026-12-06] "I want creators to include people who
 * create, like photographers, designers, dancers, singers, artists, etc."
 * Pick: "People who make work". Places stay on Businesses: museums, theaters,
 * dance studios, bookstores, printing, branding.
 *
 * Two lists, one rule. A group slug brings itself and every child. A craft
 * slug is one subcategory under a group that otherwise stays on Businesses
 * (Graphic Design sits under Creative & Media, beside Printing & Signage).
 *
 * This is NOT TYPE_CATEGORY_SLUGS.creator. That one still means the Creators &
 * Influencers group: it feeds the weekly featured buckets and the creator page
 * path (lib/listings/creatorCategories.ts), and neither changed.
 */
export const CREATOR_TAB_GROUP_SLUGS = ['creators-influencers', 'photography-videography'] as const

export const CREATOR_CRAFT_SLUGS = [
  'graphic-design',
  'web-app-design',
  'visual-art-illustration',
  'music-recording',
  'musicians-singers',
  'dancers-choreographers',
  'authors-writers',
  'poetry-spoken-word',
] as const

/**
 * Every Creators-tab slug in the seed tree, children of the two groups
 * included. Only for places that have a slug and no tree to look up a parent
 * in: the proxy's redirect of an old `?category=` link. tests/creator-crafts-326
 * keeps it equal to supabase/seed.sql.
 */
export const CREATOR_TAB_LINK_SLUGS: readonly string[] = [
  ...CREATOR_TAB_GROUP_SLUGS,
  ...CREATOR_CRAFT_SLUGS,
  // photography-videography
  'portrait-photography',
  'wedding-photography',
  'event-photography',
  'commercial-photography',
  'real-estate-photography',
  'content-creation-reels',
  'photography',
  'videography-film',
  // creators-influencers
  'influencers',
  'video-creators',
  'podcasters',
  'streamers',
  'writers-newsletters',
]

const CREATOR_TAB_GROUPS: ReadonlySet<string> = new Set(CREATOR_TAB_GROUP_SLUGS)
const CREATOR_CRAFTS: ReadonlySet<string> = new Set(CREATOR_CRAFT_SLUGS)

/**
 * True when a category belongs on the Creators tab. Pass the parent's slug
 * for a subcategory; without it, a child of a Creator group (Wedding
 * Photography) cannot be told apart and reads as a Business.
 */
export function isCreatorTabCategory(
  slug: string | null | undefined,
  parentSlug?: string | null
): boolean {
  if (!slug) return false
  if (CREATOR_TAB_GROUPS.has(slug) || CREATOR_CRAFTS.has(slug)) return true
  return !!parentSlug && CREATOR_TAB_GROUPS.has(parentSlug)
}

/**
 * Whether a `?category=` link belongs on the Creators tab (ticket 326). Read
 * by slug alone, so it works without the tree: links, the proxy redirect and
 * card chips all use it. A retired slug answers as the slug it moved to.
 */
export function isCreatorTabLink(category: string | null | undefined): boolean {
  return !!category && CREATOR_TAB_LINK_SLUGS.includes(resolveCategorySlug(category))
}

/** The ids of every Creators-tab category in the live tree. A slug not in the tree is skipped. */
export function creatorTabCategoryIds(categories: readonly CategoryNode[]): string[] {
  const slugOf = new Map(categories.map((c) => [c.id, c.slug]))
  return categories
    .filter((c) => isCreatorTabCategory(c.slug, c.parent_id ? slugOf.get(c.parent_id) : null))
    .map((c) => c.id)
}

/**
 * The Businesses tab (tickets 322, 326): every category except the Creators
 * tab's. The search sends these ids with BUSINESSES_TAB_TYPE, so a row matches
 * by its category alone and a business-typed photographer stays on Creators.
 * Events and jobs are kept out by the query itself.
 */
export function businessesCategoryIds(categories: readonly CategoryNode[]): string[] {
  const creators = new Set(creatorTabCategoryIds(categories))
  return categories.filter((c) => !creators.has(c.id)).map((c) => c.id)
}

/**
 * The `p_entity_type` the Businesses tab sends: a value no row has. The
 * search's type predicate is `entity_type = p OR category_id = ANY(ids) OR
 * location_type = ANY(...)`; with `business` there, every business-typed
 * photographer would match through the first arm. With this, only the
 * category arm can match. `entity_type` is plain text in the database, so the
 * value is legal; every published page has a category (prod, 2026-12-06), so
 * none drops off. Never written to a row.
 */
export const BUSINESSES_TAB_TYPE = '__by_category__'

/**
 * The same test the SQL type predicate runs, for rows already in memory.
 * `typeCategoryIds` must come from expandTypeCategoryIds for the same type.
 */
export function listingMatchesType(
  type: string,
  listing: TypeMatchable,
  typeCategoryIds: ReadonlySet<string> | readonly string[]
): boolean {
  if (listing.entity_type === type) return true
  const ids = typeCategoryIds instanceof Set ? typeCategoryIds : new Set(typeCategoryIds)
  if (listing.category_id && ids.has(listing.category_id)) return true
  const locs: readonly string[] = typeLocationTypes(type)
  return listing.location_type !== null && locs.includes(listing.location_type)
}

/**
 * The type predicate as a PostgREST `.or()` filter, for the queries that do not
 * go through the RPC. Values are UUIDs and fixed enum strings, so no quoting is
 * needed, but anything else is rejected rather than interpolated.
 */
export function typeOrFilter(type: string, typeCategoryIds: readonly string[]): string {
  const safe = /^[a-z0-9_-]+$/i
  if (!safe.test(type)) throw new Error('typeOrFilter: unexpected type value')
  const parts = [`entity_type.eq.${type}`]
  const ids = typeCategoryIds.filter((id) => safe.test(id))
  if (ids.length > 0) parts.push(`category_id.in.(${ids.join(',')})`)
  const locs = typeLocationTypes(type)
  if (locs.length > 0) parts.push(`location_type.in.(${locs.join(',')})`)
  return parts.join(',')
}

/** One `facet_kind='cell'` row from facet_counts, already parsed. */
export interface FacetCell extends TypeMatchable {
  count: number
}

/** `entity_type|category_id|location_type`, with empty segments for NULL. */
export function parseCellKey(key: string, count: number): FacetCell | null {
  const parts = key.split('|')
  if (parts.length !== 3 || !parts[0]) return null
  return {
    entity_type: parts[0],
    category_id: parts[1] || null,
    location_type: parts[2] || null,
    count,
  }
}

export interface RollupOptions {
  /** The entity types to report a count for (the sidebar's chips). */
  types: readonly string[]
  /** The active type filter, if any. Category counts respect it. */
  activeType?: string | null
  /** The active category id, if any. Type counts respect it. */
  activeCategoryId?: string | null
  /**
   * The category ids the search was sent with the active type, when the
   * caller already has them. The Businesses tab (ticket 322) sends `business`
   * with every non-creator category, which expandTypeCategoryIds cannot know.
   */
  activeTypeCategoryIds?: readonly string[] | null
}

/**
 * Turns the cells into the sidebar's two count maps.
 *
 * The cells come from facet_counts' `frame`: every active filter EXCEPT category
 * and type. So each map can ignore its own selection (picking Food & Dining must
 * not turn every other category to 0) while respecting the other one.
 *
 *   category[slug] — cells that match the active type; a parent counts itself
 *                    plus all of its children, matching the search predicate
 *                    `category_id = p OR parent_id = p`.
 *   type[type]     — cells inside the active category, per listingMatchesType.
 */
export function rollupCells(
  cells: readonly FacetCell[],
  categories: readonly CategoryNode[],
  opts: RollupOptions
): { category: Record<string, number>; type: Record<string, number> } {
  const byId = new Map(categories.map((c) => [c.id, c]))

  const activeTypeIds = opts.activeType
    ? new Set(opts.activeTypeCategoryIds ?? expandTypeCategoryIds(opts.activeType, categories))
    : null

  const category: Record<string, number> = {}
  for (const cell of cells) {
    if (
      opts.activeType &&
      activeTypeIds &&
      !listingMatchesType(opts.activeType, cell, activeTypeIds)
    ) {
      continue
    }
    const own = cell.category_id ? byId.get(cell.category_id) : undefined
    if (!own) continue
    category[own.slug] = (category[own.slug] ?? 0) + cell.count
    const parent = own.parent_id ? byId.get(own.parent_id) : undefined
    if (parent) category[parent.slug] = (category[parent.slug] ?? 0) + cell.count
  }

  const inActiveCategory = (cell: FacetCell): boolean => {
    if (!opts.activeCategoryId) return true
    if (cell.category_id === opts.activeCategoryId) return true
    const own = cell.category_id ? byId.get(cell.category_id) : undefined
    return own?.parent_id === opts.activeCategoryId
  }

  const typeIds = new Map(opts.types.map((t) => [t, new Set(expandTypeCategoryIds(t, categories))]))
  const type: Record<string, number> = {}
  for (const t of opts.types) type[t] = 0
  for (const cell of cells) {
    if (!inActiveCategory(cell)) continue
    for (const t of opts.types) {
      if (listingMatchesType(t, cell, typeIds.get(t) ?? new Set()))
        type[t] = (type[t] ?? 0) + cell.count
    }
  }

  return { category, type }
}
