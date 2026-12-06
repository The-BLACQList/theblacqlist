import type { SupabaseClient } from '@supabase/supabase-js'

import { resolveCategorySlug } from '@/lib/categories/retired'
import { VALID_ENTITY_TYPES } from '@/lib/constants/listing'
import { isFeatureEnabled } from '@/lib/env'
import { BUSINESS_LEVELS, isBusinessLevel } from '@/lib/listings/levels'
import { ORDER_PLATFORM_IDS, isZip } from '@/lib/listings/whereSold'
import { expandSearchQuery } from '@/lib/search/wordFamilies'
import {
  BUSINESSES_TAB_TYPE,
  businessesCategoryIds,
  creatorTabCategoryIds,
  expandTypeCategoryIds,
  isMappedType,
  parseCellKey,
  rollupCells,
  typeLocationTypes,
  typeOrFilter,
  type CategoryNode,
  type FacetCell,
} from '@/lib/listings/type-shortcuts'

/**
 * Faceted-search support: attribute taxonomy loaders, slug → id resolution,
 * and the two Postgres RPC wrappers (search_listings_faceted, facet_counts).
 *
 * The Supabase generated types do not yet include the new RPCs, so calls go
 * through a thin cast (the same pattern lib/services/search.ts uses for
 * search_by_similarity).
 */

export type PriceRange = '$' | '$$' | '$$$' | '$$$$'
export const PRICE_RANGES: PriceRange[] = ['$', '$$', '$$$', '$$$$']

export type SortKey = 'relevance' | 'rating' | 'reviews' | 'newest' | 'name' | 'saves' | 'distance'

/**
 * The always-available sort choices, in dropdown order.
 *
 * 'distance' is deliberately NOT here: it is only meaningful once the visitor
 * has shared a location, so the UI adds it conditionally (C3.3). SORT_KEYS is
 * the acceptance list and DOES include it — the two used to be the same array,
 * and keeping them identical would have meant either offering a sort that
 * returns an arbitrary order or rejecting a URL the server can honor.
 */
export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'rating', label: 'Top Rated' },
  { value: 'reviews', label: 'Most Reviewed' },
  { value: 'newest', label: 'Newest' },
  { value: 'saves', label: 'Most Saved' },
  { value: 'name', label: 'Name (A–Z)' },
]

/** The sort option offered only when coordinates are present. */
export const DISTANCE_SORT_OPTION: { value: SortKey; label: string } = {
  value: 'distance',
  label: 'Nearest',
}

export const SORT_KEYS: SortKey[] = [...SORT_OPTIONS.map((o) => o.value), 'distance']

export interface FacetValue {
  id: string
  name: string
  slug: string
  icon: string | null
}

export interface FacetGroupData {
  id: string
  name: string
  slug: string
  input_type: 'checkbox' | 'radio'
  applies_to: string[]
  values: FacetValue[]
}

export interface FacetCounts {
  /** attribute_value id → count */
  attribute: Record<string, number>
  /** price symbol → count */
  price: Record<string, number>
  /** count of listings open now under the current filters */
  openNow: number
  /**
   * True when the counts are absent rather than genuinely zero.
   *
   * The sidebar disables any control whose count is 0, so an all-zero object
   * reads to the visitor as "every one of these filters matches nothing" and
   * greys out the entire panel with no explanation. That is exactly what an
   * unreachable `facet_counts` RPC produced before this flag existed, and it is
   * indistinguishable at the UI from the legitimate all-zero case.
   *
   * When it is set, the controls stay enabled and the count badges are hidden:
   * a filter that might work beats a filter that is definitely dead. Same
   * principle as `radiusUnavailable` on ListingsResult — do not let a failure
   * impersonate an answer.
   */
  countsUnavailable?: boolean
  /**
   * category slug → count, a parent including its subcategories, ignoring the
   * current category pick. Undefined until the RPC returns it; the sidebar then
   * shows every category with no badge rather than hiding them all.
   */
  category?: Record<string, number>
  /** entity type → count, ignoring the current type pick. Same undefined rule. */
  type?: Record<string, number>
  /**
   * business level → count, ignoring the current level pick. A listing counts
   * once for its main level and once per extra. Undefined when the database
   * predates the level migration; the sidebar then hides the Level section.
   */
  level?: Record<string, number>
}

/** Raw (URL) facet inputs before slug → id resolution. */
export interface RawFacetParams {
  q?: string
  category?: string
  city?: string
  type?: string
  trust_tier?: string
  /**
   * Multi-select. One URL key holding a CSV, validated elementwise upstream
   * (searchSchema), so an unknown value is a 400 rather than a filter that
   * quietly disappears and widens the page.
   */
  location_type?: string[]
  ownership?: string
  /** Business levels, multi-select, validated upstream. Matches main OR extra level. */
  level?: string[]
  price?: string[]
  attrs?: string[]
  open_now?: boolean
  /** Only pages whose owner turned on "Open to partnerships" (ticket 134). */
  partners?: boolean
  /** Only Premium pages with a deal up now (part G). Ignored while the coupons flag is off. */
  deals?: boolean
  /**
   * Delivery apps (part D), multi-select, validated upstream. Matches a page
   * linked on ANY of them. Ignored while the orderWhereSold flag is off.
   */
  order_on?: string[]
  /** A 5-digit zip: pages stocked in a store there or nationwide (part D). Same flag. */
  sold_near?: string
  /** "Near You" — all three or none. Validated upstream (searchSchema). */
  lat?: number
  lng?: number
  radius?: number
  /**
   * The Discover Businesses tab (ticket 322). With no `type`, the search asks
   * for businesses and every business category, which leaves creator pages
   * out. A `type` (a collection chip such as Professionals) wins over it.
   */
  businessesOnly?: boolean
}

/**
 * Slugs the caller asked to filter by that do not exist.
 *
 * This type exists because "not asked for" and "asked for, but no such thing"
 * both used to collapse to `null` in ResolvedFacetParams — and `null` means
 * "apply no filter" in search_listings_faceted. So `?city=not-a-real-city`
 * silently dropped the city filter and returned the entire index, which reads
 * to a caller as "every listing is in that city." Keeping the misses separate
 * is what lets a caller answer 400 instead of 200-with-wrong-data.
 */
export interface UnresolvedFacets {
  city?: string
  category?: string
  attrs?: string[]
  /**
   * Level values that are not one of the four. `?level=suplier` must come back
   * empty, not as the whole directory, the same rule as an unknown attribute.
   */
  levels?: string[]
  /**
   * A type that is closed right now. Only `job`, while the jobsOpen flag is off
   * (ticket 291): `?type=job` comes back empty, not as job listings.
   */
  type?: string
}

/**
 * The result of resolution: RPC args plus whatever failed to resolve.
 *
 * Deliberately a wrapper rather than extra keys on ResolvedFacetParams —
 * searchFacetedIds and getFacetCounts spread that object straight into the RPC
 * call, and PostgREST rejects an unknown parameter. A wrapper makes that
 * mistake unrepresentable instead of relying on every future RPC wrapper
 * remembering to strip a field.
 */
export interface FacetResolution {
  params: ResolvedFacetParams
  unresolved: UnresolvedFacets
  /**
   * On the Businesses tab only: the Creators-tab category ids (ticket 326).
   * A collection chip (Services) matches by location type too, which a
   * photographer who travels to clients would pass, so the page drops these
   * rows after the search (lib/listings/query.ts offTab).
   */
  creatorCategoryIds?: string[]
}

/** True when any requested slug failed to resolve. */
export function hasUnresolved(u: UnresolvedFacets): boolean {
  return !!(
    u.city ||
    u.category ||
    (u.attrs && u.attrs.length > 0) ||
    (u.levels && u.levels.length > 0) ||
    !!u.type
  )
}

/** Resolved RPC arguments (ids instead of slugs). */
export interface ResolvedFacetParams {
  p_q: string | null
  p_category_id: string | null
  p_city_id: string | null
  p_entity_type: string | null
  p_trust_tier: string | null
  /**
   * The plural arg added by 20260904000000_search_location_types.sql. The
   * singular `p_location_type` still exists in both functions, but nothing here
   * sends it any more — it stays in the database only so the previously
   * deployed code kept working between the migration and this release, and it
   * is dropped in its own migration once that window has closed.
   */
  p_location_types: string[] | null
  p_ownership_label: string | null
  p_price_ranges: string[] | null
  p_attribute_values: string[] | null
  p_open_now: boolean | null
  p_lat: number | null
  p_lng: number | null
  p_radius_miles: number | null
  /**
   * What a Type shortcut reaches past its own `entity_type`: the mapped
   * categories (parents plus children) and location types, from
   * lib/listings/type-shortcuts.ts. Added by 20260924000000. NULL for a type
   * with no mapping, and never sent as NULL (see rpcArgs), so a request without
   * a mapped type is the same call the pre-migration functions accept.
   */
  p_type_category_ids: string[] | null
  p_type_location_types: string[] | null
  /**
   * Business levels (grower / maker / supplier / local), added by
   * 20261017000000_business_levels.sql. Matches a listing whose main level OR
   * any extra level is in the set. Never sent as NULL (see rpcArgs), so a
   * request without a level pick is the same call the older functions accept.
   */
  p_levels: string[] | null
  /**
   * Pages with "Open to partnerships" on (ticket 134). The argument is on both
   * functions since 20261008010000_creator_entity.sql. TRUE or never sent (see
   * rpcArgs): the functions read NULL and FALSE alike as "no filter".
   */
  p_open_to_partnerships: true | null
  /**
   * Premium pages with a deal up now (part G), added by
   * 20261117000000_listing_deals.sql. TRUE or never sent (see rpcArgs), so a
   * call without the filter resolves against the older functions too.
   */
  p_has_deals: true | null
  /**
   * Delivery apps and "sold near" zip (part D), added by
   * 20261118000000_order_where_sold.sql. Never sent as NULL (see rpcArgs), so a
   * call without them resolves against the older functions too.
   */
  p_platforms: string[] | null
  p_stockist_zip: string | null
  /**
   * FALSE while the jobsOpen flag is off, so job rows leave the totals and the
   * facet counts too, not just the hydrated page (ticket 317, added by
   * 20261214000000_search_match_first.sql). Never sent as NULL (see rpcArgs).
   */
  p_include_jobs: false | null
}

/** The two keys only the 20260924000000 signatures accept. */
const TYPE_KEYS = ['p_type_category_ids', 'p_type_location_types'] as const

// The new tables/RPCs are not in the generated Database types yet, so accept the
// library-default (untyped-schema) client. This lets `.from('attribute_groups')`
// and `.rpc('facet_counts')` resolve without regenerating types.
type AnyClient = SupabaseClient
type RpcFn = (
  fn: string,
  args: Record<string, unknown>
) => Promise<{ data: unknown; error: unknown }>

/**
 * The RPC args with the type keys dropped when they are NULL.
 *
 * PostgREST resolves a function by the names of the args it is sent, and
 * rejects a name it does not know. Omitting the keys when there is nothing to
 * send keeps every call without a mapped type identical to today's, so it
 * resolves before and after the migration alike.
 */
export function rpcArgs<T extends Record<string, unknown>>(args: T): Record<string, unknown> {
  const out: Record<string, unknown> = { ...args }
  // "lawyer" also searches "law", "dentists" also searches "dental". Done here
  // so both RPCs and every caller see the same words (ticket 172).
  if (typeof out.p_q === 'string') out.p_q = expandSearchQuery(out.p_q)
  for (const k of TYPE_KEYS) if (out[k] == null) delete out[k]
  // Same rule for the level key. There is deliberately no retry without it: a
  // level pick the database cannot honor must fail (the caller shows "filters
  // unavailable"), not quietly come back as the whole directory.
  if (out.p_levels == null) delete out.p_levels
  if (out.p_open_to_partnerships == null) delete out.p_open_to_partnerships
  if (out.p_has_deals == null) delete out.p_has_deals
  if (out.p_platforms == null) delete out.p_platforms
  if (out.p_stockist_zip == null) delete out.p_stockist_zip
  if (out.p_include_jobs == null) delete out.p_include_jobs
  return out
}

function withoutTypeKeys(args: Record<string, unknown>): Record<string, unknown> {
  const out = { ...args }
  for (const k of TYPE_KEYS) delete out[k]
  // Without its category ids the Businesses tab's type matches nothing.
  if (out.p_entity_type === BUSINESSES_TAB_TYPE) out.p_entity_type = 'business'
  return out
}

function isUnknownSignature(error: unknown): boolean {
  return !!error && (error as { code?: unknown }).code === 'PGRST202'
}

/**
 * Calls an RPC, and if it fails while carrying the type keys, calls it once
 * more without them. That second call is the pre-migration signature, so a
 * deploy that lands before 20260924000000 still answers, with the old exact
 * `entity_type` behavior, rather than failing the page.
 */
async function callWithTypeFallback(
  supabase: AnyClient,
  fn: string,
  args: Record<string, unknown>
): Promise<{ data: unknown; error: unknown }> {
  const rpc = supabase.rpc.bind(supabase) as unknown as RpcFn
  const first = await rpc(fn, args)
  // A database without 20261214000000 does not know p_include_jobs, and
  // PostgREST answers PGRST202 (no function with those argument names). Ask
  // again without it: the job rows then come back, and the hydration step
  // drops them from the page as it did before ticket 317. Any other error is
  // a real failure and is not retried.
  if (isUnknownSignature(first.error) && 'p_include_jobs' in args) {
    const { p_include_jobs: _jobs, ...rest } = args
    void _jobs
    return callWithTypeFallback(supabase, fn, rest)
  }
  if (
    !first.error ||
    !TYPE_KEYS.some((k) => k in args) ||
    'p_levels' in args ||
    'p_open_to_partnerships' in args ||
    'p_has_deals' in args ||
    'p_platforms' in args ||
    'p_stockist_zip' in args
  )
    return first
  return rpc(fn, withoutTypeKeys(args))
}

/**
 * A category id plus the ids of its direct children: the same set the RPC's
 * `category_id = p OR parent_id = p` predicate matches. The tree is two levels
 * deep, so direct children are all of them.
 */
export async function categoryWithChildren(
  supabase: AnyClient,
  categoryId: string
): Promise<string[]> {
  const { data } = await supabase.from('categories').select('id').eq('parent_id', categoryId)
  const childIds = ((data as { id: string }[] | null) ?? []).map((c) => c.id)
  return [categoryId, ...childIds]
}

/** Every category as a tree node. The table is small and read-only here. */
export async function loadCategoryNodes(supabase: AnyClient): Promise<CategoryNode[]> {
  const { data } = await supabase.from('categories').select('id, slug, parent_id')
  return ((data as CategoryNode[] | null) ?? []).filter((c) => c && c.id && c.slug)
}

/**
 * Loads active attribute groups with their active values, ordered for display.
 * Filtered to the given entity type via `applies_to` (empty applies_to = all).
 */
export async function loadAttributeGroups(
  supabase: AnyClient,
  entityType?: string
): Promise<FacetGroupData[]> {
  const { data } = await supabase
    .from('attribute_groups')
    .select(
      `id, name, slug, input_type, applies_to, display_order, is_filterable,
       attribute_values(id, name, slug, icon, display_order, is_active)`
    )
    .eq('is_active', true)
    .eq('is_filterable', true)
    .order('display_order')

  const rows = (data ?? []) as unknown as Array<{
    id: string
    name: string
    slug: string
    input_type: 'checkbox' | 'radio'
    applies_to: string[]
    attribute_values: Array<{
      id: string
      name: string
      slug: string
      icon: string | null
      display_order: number
      is_active: boolean
    }> | null
  }>

  return rows
    .filter((g) => {
      if (!entityType) return true
      if (!g.applies_to || g.applies_to.length === 0) return true
      return g.applies_to.includes(entityType)
    })
    .map((g) => ({
      id: g.id,
      name: g.name,
      slug: g.slug,
      input_type: g.input_type,
      applies_to: g.applies_to ?? [],
      values: (g.attribute_values ?? [])
        .filter((v) => v.is_active)
        .sort((a, b) => a.display_order - b.display_order)
        .map((v) => ({ id: v.id, name: v.name, slug: v.slug, icon: v.icon })),
    }))
    .filter((g) => g.values.length > 0)
}

/**
 * Resolves category/city/attribute slugs to ids and assembles the RPC args,
 * reporting alongside them any requested slug that does not exist.
 *
 * Callers that serve a public contract (app/api/search) should reject on
 * `unresolved` rather than run the query — see UnresolvedFacets.
 */
export async function resolveFacetParams(
  supabase: AnyClient,
  raw: RawFacetParams
): Promise<FacetResolution> {
  const mappedType = isMappedType(raw.type)
  const businessesTab = !!raw.businessesOnly
  const businessesOnly = businessesTab && !raw.type
  const [categoryRes, cityRes, attrRes, categoryNodes] = await Promise.all([
    // A retired slug (ticket 313) from an old link answers as the kept one.
    raw.category
      ? supabase
          .from('categories')
          .select('id')
          .eq('slug', resolveCategorySlug(raw.category))
          .maybeSingle()
      : Promise.resolve({ data: null }),
    raw.city
      ? supabase.from('cities').select('id').eq('slug', raw.city).maybeSingle()
      : Promise.resolve({ data: null }),
    raw.attrs && raw.attrs.length > 0
      ? // `slug` is selected as well as `id` so a miss can be named back to the
        // caller — .in() returns only the rows that matched, never the gaps.
        supabase.from('attribute_values').select('id, slug').in('slug', raw.attrs)
      : Promise.resolve({ data: [] }),
    // Only a mapped type needs the tree. Business, event, job and vendor stay
    // exact `entity_type` matches and cost no extra query.
    mappedType || businessesTab
      ? loadCategoryNodes(supabase)
      : Promise.resolve([] as CategoryNode[]),
  ])

  const categoryId = (categoryRes.data as { id: string } | null)?.id ?? null
  const cityId = (cityRes.data as { id: string } | null)?.id ?? null
  const attrRows = (attrRes.data as { id: string; slug: string }[] | null) ?? []
  const attrIds = attrRows.map((r) => r.id)

  const unresolved: UnresolvedFacets = {}
  if (raw.category && !categoryId) unresolved.category = raw.category
  if (raw.city && !cityId) unresolved.city = raw.city
  if (raw.attrs && raw.attrs.length > 0) {
    const found = new Set(attrRows.map((r) => r.slug))
    const missing = raw.attrs.filter((s) => !found.has(s))
    if (missing.length > 0) unresolved.attrs = missing
  }

  // If the tree did not load, the ids come back empty and are sent as NULL, so
  // the search falls back to the exact type rather than failing.
  // Creators (ticket 326) is wider than the Creators & Influencers group the
  // `creator` type maps to elsewhere: every craft category comes too.
  const typeCategoryIds = mappedType
    ? raw.type === 'creator'
      ? creatorTabCategoryIds(categoryNodes)
      : expandTypeCategoryIds(raw.type, categoryNodes)
    : businessesOnly
      ? businessesCategoryIds(categoryNodes)
      : []
  const typeLocations = mappedType ? [...typeLocationTypes(raw.type)] : []

  const levels = BUSINESS_LEVELS.filter((l) => raw.level?.includes(l))
  const unknownLevels = (raw.level ?? []).filter((l) => l && !isBusinessLevel(l))
  if (unknownLevels.length > 0) unresolved.levels = unknownLevels

  // Jobs closed (founder 2026-11-27: "We'll take jobs off altogether").
  if (raw.type === 'job' && !isFeatureEnabled('jobsOpen')) unresolved.type = raw.type

  const whereSoldOn = isFeatureEnabled('orderWhereSold')
  const platforms = ORDER_PLATFORM_IDS.filter((p) => raw.order_on?.includes(p))
  const soldNear = isZip(raw.sold_near) ? raw.sold_near : null

  const price =
    raw.price?.filter((p): p is PriceRange => (PRICE_RANGES as string[]).includes(p)) ?? []

  return {
    params: {
      p_q: raw.q?.trim() || null,
      p_category_id: categoryId,
      p_city_id: cityId,
      // Businesses matches by category alone (BUSINESSES_TAB_TYPE). With no
      // tree it falls back to `business`, as a mapped type falls back to its
      // exact type, rather than to a value that matches nothing.
      p_entity_type:
        raw.type ||
        (businessesOnly ? (typeCategoryIds.length > 0 ? BUSINESSES_TAB_TYPE : 'business') : null),
      p_trust_tier: raw.trust_tier || null,
      // An empty array is the same as no filter, and it must be sent as NULL:
      // the RPC treats both as inert, but `[]` through PostgREST is a longer
      // way to say nothing and would read as a filter in a logged arg set.
      p_location_types: raw.location_type?.length ? raw.location_type : null,
      p_ownership_label: raw.ownership || null,
      p_price_ranges: price.length > 0 ? price : null,
      p_attribute_values: attrIds.length > 0 ? attrIds : null,
      p_open_now: raw.open_now ? true : null,
      // Passed straight through — there is nothing to resolve, and coordinates
      // must never be persisted. They reach the RPC and stop there; per
      // data-privacy.md they are deliberately absent from logSearchEvent.
      p_lat: raw.lat ?? null,
      p_lng: raw.lng ?? null,
      p_radius_miles: raw.radius ?? null,
      p_type_category_ids: typeCategoryIds.length > 0 ? typeCategoryIds : null,
      p_type_location_types: typeLocations.length > 0 ? typeLocations : null,
      p_levels: levels.length > 0 ? levels : null,
      p_open_to_partnerships: raw.partners ? true : null,
      // Off, the filter is dropped rather than sent to a database that may not have it.
      p_has_deals: raw.deals && isFeatureEnabled('coupons') ? true : null,
      // Same for part D's two filters.
      p_platforms: platforms.length > 0 && whereSoldOn ? platforms : null,
      p_stockist_zip: soldNear && whereSoldOn ? soldNear : null,
      p_include_jobs: isFeatureEnabled('jobsOpen') ? null : false,
    },
    unresolved,
    ...(businessesTab ? { creatorCategoryIds: creatorTabCategoryIds(categoryNodes) } : {}),
  }
}

/**
 * Runs search_listings_faceted: returns the ordered page of listing ids plus
 * the total match count. Hydration of the rich listing rows happens in the
 * caller (reusing the existing nested SELECT).
 */
export async function searchFacetedIds(
  supabase: AnyClient,
  resolved: ResolvedFacetParams,
  sort: SortKey,
  limit: number,
  offset: number
): Promise<{ ids: string[]; total: number; error: boolean }> {
  const { data, error } = await callWithTypeFallback(
    supabase,
    'search_listings_faceted',
    rpcArgs({ ...resolved, p_sort: sort, p_limit: limit, p_offset: offset })
  )

  if (error) return { ids: [], total: 0, error: true }

  const rows = (data as Array<{ id: string; total_count: number }> | null) ?? []
  return {
    ids: rows.map((r) => r.id),
    total: rows.length > 0 ? Number(rows[0]!.total_count) : 0,
    error: false,
  }
}

/**
 * Fallback id query via PostgREST, used when the faceted RPC is unavailable
 * (e.g. the migration has not been applied yet). Honors the scalar filters and
 * text search but not price / attributes / open-now (which the RPC owns), so
 * basic browse keeps working even before the RPC is deployed.
 */
export async function legacyFacetedIds(
  supabase: AnyClient,
  resolved: ResolvedFacetParams,
  limit: number,
  offset: number
): Promise<{ ids: string[]; total: number }> {
  let q = supabase
    .from('listings')
    .select('id', { count: 'exact' })
    .eq('status', 'published')
    .eq('discover_hold', false)
    .is('deleted_at', null)
    .eq('flag_status', 'none')
  // Jobs closed (ticket 291): no job listings mixed into a plain browse.
  if (!isFeatureEnabled('jobsOpen')) q = q.neq('entity_type', 'job')

  // A category means itself plus its subcategories, the same as the RPC.
  if (resolved.p_category_id) {
    q = q.in('category_id', await categoryWithChildren(supabase, resolved.p_category_id))
  }
  if (resolved.p_city_id) q = q.eq('city_id', resolved.p_city_id)
  if (resolved.p_entity_type) {
    q =
      resolved.p_type_category_ids || resolved.p_type_location_types
        ? q.or(typeOrFilter(resolved.p_entity_type, resolved.p_type_category_ids ?? []))
        : q.eq('entity_type', resolved.p_entity_type)
  }
  if (resolved.p_trust_tier) q = q.eq('trust_tier', resolved.p_trust_tier)
  // `.in()` rather than `.eq()`, and guarded on length: `.in('x', [])` compiles
  // to `x=in.()`, which matches nothing — so an empty array here would empty
  // the page instead of leaving the filter off, the same trap the RPC's
  // array_length test avoids on the SQL side.
  if (resolved.p_location_types?.length) {
    q = q.in('location_type', resolved.p_location_types)
  }
  if (resolved.p_ownership_label) q = q.eq('ownership_label', resolved.p_ownership_label)
  if (resolved.p_q) {
    q = q.textSearch('search_vector', expandSearchQuery(resolved.p_q), {
      type: 'websearch',
      config: 'english',
    })
  }

  // Featured leads only when browsing. With a keyword this path cannot rank by
  // match strength, so it at least does not push featured listings ahead of
  // better matches. [Decision — founder, 2026-09-24] relevance first.
  if (!resolved.p_q) q = q.order('is_featured', { ascending: false })
  const { data, count } = await q
    .order('save_count', { ascending: false })
    .range(offset, offset + limit - 1)

  const ids = ((data as { id: string }[] | null) ?? []).map((r) => r.id)
  return { ids, total: count ?? 0 }
}

/** Runs facet_counts and shapes the result into a FacetCounts map. */
export async function getFacetCounts(
  supabase: AnyClient,
  resolved: ResolvedFacetParams
): Promise<FacetCounts> {
  // facet_counts does not take an ownership arg (the Ownership control shows no
  // per-option counts, like Trust Level). Strip it so PostgREST doesn't reject
  // the call for an unknown parameter. Ownership still filters the actual result
  // set via search_listings_faceted.
  const { p_ownership_label: _ownership, ...countArgs } = resolved
  void _ownership
  const { data, error } = await callWithTypeFallback(supabase, 'facet_counts', rpcArgs(countArgs))

  const counts: FacetCounts = { attribute: {}, price: {}, openNow: 0 }
  // Not zero counts. No counts. The sidebar needs to know which one it got.
  if (error) return { ...counts, countsUnavailable: true }

  const rows =
    (data as Array<{ facet_kind: string; facet_key: string; facet_count: number }> | null) ?? []
  const cells: FacetCell[] = []
  for (const row of rows) {
    const n = Number(row.facet_count)
    if (row.facet_kind === 'attribute') counts.attribute[row.facet_key] = n
    else if (row.facet_kind === 'price') counts.price[row.facet_key] = n
    else if (row.facet_kind === 'open_now') counts.openNow = n
    else if (row.facet_kind === 'level') (counts.level ??= {})[row.facet_key] = n
    else if (row.facet_kind === 'cell') {
      const cell = parseCellKey(row.facet_key, n)
      if (cell) cells.push(cell)
    }
  }

  // No cells means the pre-migration function answered. Leave the category and
  // type maps undefined so the sidebar shows every option without a badge,
  // rather than reading "no cells" as "every category is empty".
  if (cells.length === 0) return counts

  const categories = await loadCategoryNodes(supabase)
  if (categories.length === 0) return counts
  const { category, type } = rollupCells(cells, categories, {
    types: VALID_ENTITY_TYPES,
    activeType: resolved.p_entity_type,
    activeTypeCategoryIds: resolved.p_type_category_ids,
    activeCategoryId: resolved.p_category_id,
  })
  return { ...counts, category, type }
}
