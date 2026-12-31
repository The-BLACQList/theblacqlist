import { ownTown } from '@/lib/listings/place'
import { isFeatureEnabled } from '@/lib/env'
import { createClient } from '@/lib/supabase/server'
import { attachLevels } from '@/lib/listings/levelRows'
import { attachJobCardData } from '@/lib/listings/jobCardQuery'
import type { DiscoveryEntity } from '@/types'
import {
  resolveFacetParams,
  searchFacetedIds,
  legacyFacetedIds,
  getFacetCounts,
  loadAttributeGroups,
  hasUnresolved,
  SORT_KEYS,
  type SortKey,
  type FacetGroupData,
  type FacetCounts,
  type RawFacetParams,
  type ResolvedFacetParams,
} from '@/lib/listings/facets'
import { listingMatchesType } from '@/lib/listings/type-shortcuts'
import { listingKind } from '@/lib/listings/kind'
import { stripFillerPhrases, withTechIt } from '@/lib/search/understand'
import { loadRescueCategories } from '@/lib/search/rescueCategories'
import { runRescue, type Understood } from '@/lib/search/rescue'

export const LISTINGS_PAGE_SIZE = 24

export interface ListingsParams {
  q?: string
  type?: string
  category?: string
  city?: string
  trust_tier?: string
  /** Multi-select; one CSV URL key. See RawFacetParams.location_type. */
  location_type?: string[]
  ownership?: string
  /** Business levels, multi-select. See lib/listings/levels.ts. */
  level?: string[]
  price?: string[]
  attrs?: string[]
  open_now?: boolean
  /** "Open to partnerships" (ticket 134). */
  partners?: boolean
  /** "Has deals" (part G). */
  deals?: boolean
  /** Delivery apps, multi-select, and a "sold near" zip (part D). */
  order_on?: string[]
  sold_near?: string
  /** "Near You" — all three or none. Validated upstream (searchSchema). */
  lat?: number
  lng?: number
  radius?: number
  sort?: string
  page?: number
  /** When true, also load attribute groups + facet counts for the sidebar. */
  withFacets?: boolean
  /** When true, never add paid slots (the AI assistant, which shows organic results only). */
  noSponsored?: boolean
  /**
   * The Discover Businesses tab (ticket 322): no creators, events or jobs.
   * See RawFacetParams.businessesOnly.
   */
  businessesOnly?: boolean
}

export interface ListingsResult {
  entities: DiscoveryEntity[]
  total: number
  page: number
  pageSize: number
  facets?: { groups: FacetGroupData[]; counts: FacetCounts }
  /**
   * True only when a radius was requested and the RPC that implements it
   * failed. Lets the caller tell "nothing within X miles" apart from "location
   * search is down" — two states that both render as an empty grid and mean
   * completely different things to the visitor (C3.3 empty states).
   */
  radiusUnavailable?: boolean
  /**
   * The same distinction for the other three deep facets (attributes, price,
   * open now). Separate from `radiusUnavailable` because the copy differs: a
   * visitor whose radius search failed is told to browse without the location,
   * and one whose price filter failed is told to clear the filters. Both are
   * "we could not answer" rather than "there is nothing", which is the whole
   * point of surfacing either.
   *
   * Mutually exclusive with `radiusUnavailable` — a request carrying both a
   * radius and a price band reports the radius, because that is the constraint
   * the visitor is most likely reading the empty grid through.
   */
  filtersUnavailable?: boolean
  /**
   * Set when the search as typed found fewer than three and a rescue filled
   * the grid after them (tickets 254 and 317, lib/search/rescue.ts). 'search'
   * means matches for `words` follow; 'browse' means only an identity phrase
   * was typed ("black owned"), so every business follows; 'category' means
   * a word named or misspelled `category`. `literalTotal` is how many
   * matched as typed: they lead the grid.
   */
  understood?: Understood
}

export type RawRow = {
  id: string
  slug: string
  name: string
  tagline: string | null
  entity_type: string
  location_type: string
  /** Read by the sponsored-placement type filter (listingMatchesType). */
  category_id: string | null
  trust_tier: string
  tier: string
  ownership_label: string
  is_featured: boolean
  is_sponsored: boolean
  logo_path: string | null
  cover_image_path: string | null
  avg_rating: number | null
  review_count: number
  save_count: number
  categories: { name: string; slug: string } | null
  cities: { name: string; slug: string; states: { code: string } | null } | null
  listing_details_business: {
    description: string | null
    city_text?: string | null
    state?: string | null
    lat?: number | null
    lng?: number | null
  } | null
}

export const NESTED_SELECT = `
  id, slug, name, tagline, entity_type, location_type, category_id, trust_tier, tier,
  ownership_label,
  is_featured, is_sponsored, logo_path, cover_image_path,
  avg_rating, review_count, save_count,
  categories!listings_category_id_fkey(name, slug),
  cities!listings_city_id_fkey(name, slug, states!cities_state_id_fkey(code)),
  listing_details_business(description, city_text, state, lat, lng)
`

const IDENTITY_GROUP_ID = 'a1000000-0000-0000-0000-000000000001'

export function mapRow(raw: RawRow): DiscoveryEntity {
  return {
    id: raw.id,
    slug: raw.slug,
    name: raw.name,
    tagline: raw.tagline ?? '',
    description: raw.listing_details_business?.description ?? '',
    entity_type: raw.entity_type as DiscoveryEntity['entity_type'],
    location_type: raw.location_type as DiscoveryEntity['location_type'],
    trust_tier: raw.trust_tier as DiscoveryEntity['trust_tier'],
    tier: raw.tier as DiscoveryEntity['tier'],
    ownership_label: raw.ownership_label as DiscoveryEntity['ownership_label'],
    is_featured: raw.is_featured,
    is_sponsored: raw.is_sponsored,
    logo_path: raw.logo_path,
    cover_image_path: raw.cover_image_path,
    avg_rating: raw.avg_rating,
    review_count: raw.review_count,
    save_count: raw.save_count,
    identity_chips: [],
    category: raw.categories ?? { name: 'General', slug: 'general' },
    city: raw.cities
      ? {
          name: raw.cities.name,
          slug: raw.cities.slug,
          state_abbr: raw.cities.states?.code ?? '',
        }
      : null,
    // Left out when a city is linked, so those cards keep their old shape.
    ...(raw.cities
      ? {}
      : {
          town: ownTown(
            raw.location_type,
            raw.listing_details_business?.city_text,
            raw.listing_details_business?.state
          ),
        }),
    lat: raw.listing_details_business?.lat ?? null,
    lng: raw.listing_details_business?.lng ?? null,
  }
}

// listing_attributes is a newer table. Query it SEPARATELY (not embedded in the
// listings select) so a database without the attributes migration still returns
// listings — the embed would otherwise error and zero out discovery results.
// Fails soft: if the table/data is absent, entities keep their empty chip list.
type LooseAttrQuery = {
  from: (t: string) => {
    select: (q: string) => {
      in: (c: string, v: string[]) => Promise<{ data: unknown; error: unknown }>
    }
  }
}

async function attachIdentityChips(
  supabase: Awaited<ReturnType<typeof createClient>>,
  entities: DiscoveryEntity[]
): Promise<void> {
  if (entities.length === 0) return
  const ids = entities.map((e) => e.id)
  const { data, error } = await (supabase as unknown as LooseAttrQuery)
    .from('listing_attributes')
    .select('listing_id, attribute_values(name, slug, group_id)')
    .in('listing_id', ids)
  if (error || !data) return

  const byListing = new Map<string, string[]>()
  for (const row of data as Array<{
    listing_id: string
    attribute_values: { name: string; slug: string; group_id: string } | null
  }>) {
    const v = row.attribute_values
    if (!v || v.group_id !== IDENTITY_GROUP_ID || v.slug === 'black-owned') continue
    const arr = byListing.get(row.listing_id) ?? []
    if (arr.length < 2) arr.push(v.name)
    byListing.set(row.listing_id, arr)
  }
  for (const e of entities) e.identity_chips = byListing.get(e.id) ?? []
}

// Event start dates fetched separately (same fail-soft pattern) so event cards can
// show a date without joining listing_details_event into the discovery select.
async function attachEventStartDates(
  supabase: Awaited<ReturnType<typeof createClient>>,
  entities: DiscoveryEntity[]
): Promise<void> {
  const eventIds = entities.filter((e) => e.entity_type === 'event').map((e) => e.id)
  if (eventIds.length === 0) return
  const { data, error } = await (supabase as unknown as LooseAttrQuery)
    .from('listing_details_event')
    .select('listing_id, starts_at, timezone')
    .in('listing_id', eventIds)
  if (error || !data) return
  const byListing = new Map(
    (data as Array<{ listing_id: string; starts_at: string; timezone: string | null }>).map((r) => [r.listing_id, r])
  )
  for (const e of entities) {
    if (e.entity_type !== 'event') continue
    e.event_starts_at = byListing.get(e.id)?.starts_at ?? null
    e.event_timezone = byListing.get(e.id)?.timezone ?? null
  }
}

// Per-user save state fetched separately (fail-soft) so discover cards show the
// correct saved/unsaved icon. Anon users (no userId) get isSaved=false.
async function attachSavedState(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string | undefined,
  entities: DiscoveryEntity[]
): Promise<void> {
  if (entities.length === 0) return
  if (!userId) {
    for (const e of entities) e.isSaved = false
    return
  }
  const ids = entities.map((e) => e.id)
  const { data, error } = await supabase
    .from('saves')
    .select('listing_id')
    .eq('user_id', userId)
    .in('listing_id', ids)
  if (error || !data) {
    for (const e of entities) e.isSaved = false
    return
  }
  const saved = new Set((data as Array<{ listing_id: string }>).map((r) => r.listing_id))
  for (const e of entities) e.isSaved = saved.has(e.id)
}

/**
 * What the search reads from a page's params. queryListings (the Discover grid)
 * and matchListingIds (the map, ticket 345) both build their search from this,
 * so the two views can never search differently.
 */
export function searchArgs(params: ListingsParams): RawFacetParams {
  return {
    // "IT support" would search only "support": Postgres drops "it" (ticket 257).
    // "near me" and "open now" are not what is wanted (ticket 317); a search
    // of only those words is a browse.
    q: params.q ? stripFillerPhrases(withTechIt(params.q)) || undefined : params.q,
    category: params.category,
    city: params.city,
    type: params.type,
    trust_tier: params.trust_tier,
    location_type: params.location_type,
    ownership: params.ownership,
    level: params.level,
    price: params.price,
    attrs: params.attrs,
    open_now: params.open_now,
    partners: params.partners,
    deals: params.deals,
    order_on: params.order_on,
    sold_near: params.sold_near,
    lat: params.lat,
    lng: params.lng,
    radius: params.radius,
    businessesOnly: params.businessesOnly,
  }
}

/**
 * A filter only the faceted RPC can answer (levels, partnerships, deals, where
 * sold, attributes, price, open now, radius). The legacy fallback can't read
 * any of them, so when the RPC fails under one the answer is "unavailable",
 * never a wider result set; and no paid slot is spliced in under one.
 */
export function isDeepFilter(resolved: ResolvedFacetParams): boolean {
  return !!(
    resolved.p_levels ||
    resolved.p_open_to_partnerships ||
    resolved.p_has_deals ||
    resolved.p_platforms ||
    resolved.p_stockist_zip ||
    resolved.p_attribute_values ||
    resolved.p_price_ranges ||
    resolved.p_open_now ||
    resolved.p_radius_miles !== null
  )
}

/** The request's Supabase client, the type queryListings works with. */
export type ListingsClient = Awaited<ReturnType<typeof createClient>>

/**
 * `client` is for scripts only (scripts/eval/grid-relevance.ts): pages and
 * routes leave it out and get the request's own client.
 */
export async function queryListings(
  params: ListingsParams,
  client?: ListingsClient
): Promise<ListingsResult> {
  const supabase = client ?? (await createClient())
  const page = Math.max(1, params.page ?? 1)
  const offset = (page - 1) * LISTINGS_PAGE_SIZE
  const sort: SortKey =
    params.sort && (SORT_KEYS as string[]).includes(params.sort)
      ? (params.sort as SortKey)
      : 'relevance'

  const {
    params: resolved,
    unresolved,
    creatorCategoryIds,
  } = await resolveFacetParams(supabase, searchArgs(params))

  const wantFacets = !!params.withFacets
  // The search keeps creator pages off the Businesses tab. An event filed
  // under a business category would still match it, and so would a craft
  // page under a collection chip that matches by location type (Services:
  // a photographer who travels to clients, ticket 326), so the page drops any
  // row that is not a business. None are published under the tab itself
  // today (prod, 2026-12-06); an exclude argument in the SQL would make the
  // total exact too.
  // The Creators tab matches every craft category, so an event or job filed
  // under one (a concert under Music & Recording) would land among the
  // creators. It drops them the same way: they have their own tab.
  const creatorCats = new Set(creatorCategoryIds ?? [])
  const offTab = (entityType: string | null | undefined, categoryId: string | null): boolean => {
    const kind = listingKind(entityType)
    if (params.businessesOnly) {
      return kind !== 'business' || (!!categoryId && creatorCats.has(categoryId))
    }
    return params.type === 'creator' && (kind === 'event' || kind === 'job')
  }
  const jobsOpen = isFeatureEnabled('jobsOpen')

  // A slug that does not exist is not "no filter" — it is a filter nothing can
  // satisfy. Falling through here would run the query with the bad filter simply
  // dropped, which tells the visitor every listing in the directory is in a city
  // that does not exist. Zero results plus the existing empty state is honest.
  // The sidebar groups still load so the page keeps its filter controls.
  if (hasUnresolved(unresolved)) {
    const groups = wantFacets ? await loadAttributeGroups(supabase, params.type) : null
    return {
      entities: [],
      total: 0,
      page,
      pageSize: LISTINGS_PAGE_SIZE,
      // The counts here were never computed, not computed as zero — the RPC is
      // never called on this path. Saying "absent" keeps every sidebar control
      // live, which matters more here than anywhere else: the visitor arrived
      // with a filter nothing can satisfy, and a panel of greyed-out controls
      // would take away the only way to pick a different one.
      facets: groups
        ? { groups, counts: { attribute: {}, price: {}, openNow: 0, countsUnavailable: true } }
        : undefined,
    }
  }

  const radiusActive = resolved.p_radius_miles !== null

  // When the user is actively faceting (attributes / price / open-now / radius),
  // suppress sponsored injection so off-filter sponsored listings don't appear.
  // Radius belongs in this list for the same reason as the rest, and one more:
  // splicing a sponsored business 200 miles away into a "within 5 miles" result
  // set is not a placement, it is a wrong answer.
  //
  // A level pick is deep too: the legacy fallback below has no level columns to
  // read on a database without the migration, and a sponsored maker spliced
  // into "Suppliers" is the same wrong answer.
  //
  // "Open to partnerships" is deep for the same reason: the legacy fallback
  // cannot read the switch, and a sponsored page with it off would sit under a
  // chip that says every result has it on.
  const deepFilter = isDeepFilter(resolved)

  // A keyword search is a question with a best answer, and a paid slot above that
  // answer is not a placement, it is a wrong answer (the "photographer" search
  // that opened on a featured restaurant). So sponsored placements show when
  // browsing only. [Decision — founder, 2026-09-24] "Relevance first."
  const injectSponsored = page === 1 && !deepFilter && !resolved.p_q && !params.noSponsored

  // Build the sponsored query (page 1, no deep filter, no keyword) so it runs in parallel.
  let spQueryPromise: Promise<{ data: unknown[] | null }> | null = null
  if (injectSponsored) {
    const now = new Date().toISOString()
    let spQuery = supabase
      .from('sponsored_placements')
      .select(
        `
        id,
        position,
        listings!sponsored_placements_listing_id_fkey(${NESTED_SELECT}, discover_hold)
      `
      )
      // 'scheduled' belongs here alongside 'active'. Nothing in this codebase
      // ever moves a row from 'scheduled' to 'active' — the status is written
      // once at creation (createSponsoredPlacement.ts:43) and there is no
      // expiry or activation job — so filtering on 'active' alone meant a
      // placement booked to start in the future NEVER started. The date window
      // below is what decides delivery; the stored status only carries the
      // states dates cannot express ('canceled', 'inactive'). Same rule the
      // admin table now reads through lib/listings/sponsoredStatus.ts, so both
      // surfaces answer from the same facts.
      .in('status', ['active', 'scheduled'])
      .lte('starts_at', now)
      .gt('ends_at', now)
      .order('position', { ascending: true })
      .limit(3)

    if (resolved.p_city_id) {
      spQuery = spQuery.or(`city_id.eq.${resolved.p_city_id},city_id.is.null`)
    }
    if (resolved.p_category_id) {
      spQuery = spQuery.or(`category_id.eq.${resolved.p_category_id},category_id.is.null`)
    }
    spQueryPromise = spQuery as unknown as Promise<{ data: unknown[] | null }>
  }

  const [searchResult, counts, groups, spResult] = await Promise.all([
    searchFacetedIds(supabase, resolved, sort, LISTINGS_PAGE_SIZE, offset),
    wantFacets ? getFacetCounts(supabase, resolved) : Promise.resolve(null),
    wantFacets ? loadAttributeGroups(supabase, params.type) : Promise.resolve(null),
    spQueryPromise ?? Promise.resolve({ data: null }),
  ])

  // Resilience: if the faceted RPC is unavailable (e.g. the migration has not
  // been applied yet), fall back to a basic PostgREST query so browse/search
  // keep working.
  //
  // Except under any deep facet. legacyFacetedIds honors only the scalar
  // filters — it cannot express haversine, attribute membership, price bands or
  // open-now at all — so falling back while one of those is requested hands the
  // visitor a WIDER result set than they asked for, under the filter chips they
  // just clicked. That is the unresolvable-slug defect wearing a different hat,
  // and it is worse than the radius case alone because it fails silently on the
  // facets the sidebar is built around. Zero results plus an honest
  // "unavailable" state is the correct answer.
  //
  // This guard used to read `radiusActive`, which covered exactly one of the
  // four deep facets; `deepFilter` above is the same set the sponsored-injection
  // suppression uses, so the two can no longer disagree about what "deep" means.
  const deepRpcFailed = !!searchResult.error && deepFilter
  let search =
    searchResult.error && !deepFilter
      ? await legacyFacetedIds(supabase, resolved, LISTINGS_PAGE_SIZE, offset)
      : deepRpcFailed
        ? { ids: [] as string[], total: 0 }
        : searchResult
  let facetCounts = counts

  // Fewer than three matched the search as typed: add what the visitor meant
  // after them (tickets 254 and 317, lib/search/rescue.ts). A search that
  // found three or more keeps exactly that, the typed matches always lead,
  // and an outage stays an outage.
  let understood: ListingsResult['understood']
  if (!searchResult.error) {
    const rescued = await runRescue({
      resolved,
      literal: searchResult,
      limit: LISTINGS_PAGE_SIZE,
      offset,
      run: (p, limit, off) => searchFacetedIds(supabase, p, sort, limit, off),
      loadCategories: () => loadRescueCategories(supabase),
    })
    if (rescued) {
      search = { ids: rescued.ids, total: rescued.total }
      understood = rescued.understood
      if (wantFacets) facetCounts = await getFacetCounts(supabase, rescued.params)
    }
  }

  // Hydrate the page of ids with the rich nested select, then reorder to the
  // RPC's ordering (the .in() filter does not preserve order).
  let organicEntities: DiscoveryEntity[] = []
  if (search.ids.length > 0) {
    // Ticket 303: a restricted owner's pages stay up but leave Discover.
    const { data } = await supabase
      .from('listings')
      .select(NESTED_SELECT)
      .in('id', search.ids)
      .eq('discover_hold', false)
    const byId = new Map<string, DiscoveryEntity>()
    for (const raw of (data as unknown as RawRow[]) ?? []) {
      if (!offTab(raw.entity_type, raw.category_id)) byId.set(raw.id, mapRow(raw))
    }
    organicEntities = search.ids.map((id) => byId.get(id)).filter((e): e is DiscoveryEntity => !!e)
    // Jobs closed (ticket 291). The RPC leaves them out too since ticket 317;
    // this stays for a database without that migration.
    if (!jobsOpen) organicEntities = organicEntities.filter((e) => e.entity_type !== 'job')
  }

  const facets =
    wantFacets && facetCounts && groups ? { groups, counts: facetCounts } : undefined

  let finalEntities = organicEntities

  if (injectSponsored) {
    const { data: spRows } = spResult as { data: unknown[] | null }
    // A placement carries a city and a category but not a type, so under a Type
    // shortcut an off-type listing would otherwise land in slot 1. Same predicate
    // the search runs, from the one mapping (lib/listings/type-shortcuts.ts).
    const activeType = resolved.p_entity_type
    const typeIds = new Set(resolved.p_type_category_ids ?? [])

    if (spRows && spRows.length > 0) {
      const sponsoredIds = new Set<string>()
      const toInject: Array<{ position: number; entity: DiscoveryEntity }> = []

      for (const sp of spRows as Array<{
        id: string
        position: number | null
        listings: unknown
      }>) {
        const raw = sp.listings as unknown as RawRow | null
        if (!raw) continue
        // Ticket 303: a restricted owner's page is not shown, paid slot or not.
        if ((raw as RawRow & { discover_hold?: boolean }).discover_hold) continue
        if (!jobsOpen && raw.entity_type === 'job') continue
        if (offTab(raw.entity_type, raw.category_id)) continue
        if (activeType && !listingMatchesType(activeType, raw, typeIds)) continue
        const position = sp.position ?? 1
        const entity: DiscoveryEntity = {
          ...mapRow(raw),
          is_sponsored: true,
          sponsored_placement_id: sp.id,
          sponsored_position: position,
        }
        sponsoredIds.add(entity.id)
        toInject.push({ position, entity })
      }

      const filtered = organicEntities.filter((e) => !sponsoredIds.has(e.id))
      const result = [...filtered]
      for (const { position, entity } of toInject.sort((a, b) => a.position - b.position)) {
        const idx = Math.min(position - 1, result.length)
        result.splice(idx, 0, entity)
      }

      finalEntities = result
    }
  }

  // Identity chips + event dates fetched separately (resilient to missing tables).
  // Levels too: see lib/listings/levelRows.ts for why they stay out of NESTED_SELECT.
  await attachLevels(supabase, finalEntities)
  await attachIdentityChips(supabase, finalEntities)
  await attachEventStartDates(supabase, finalEntities)
  // Job cards show pay, kind of work, business and closing date (ticket 149).
  await attachJobCardData(supabase, finalEntities)

  // Per-user save state for the card bookmark icon (fail-soft; anon → all false).
  const {
    data: { user },
  } = await supabase.auth.getUser()
  await attachSavedState(supabase, user?.id, finalEntities)

  return {
    entities: finalEntities,
    total: search.total,
    page,
    pageSize: LISTINGS_PAGE_SIZE,
    facets,
    ...(understood ? { understood } : {}),
    // Radius wins when both are in play — see the ListingsResult comment.
    ...(deepRpcFailed ? (radiusActive ? { radiusUnavailable: true } : { filtersUnavailable: true }) : {}),
  }
}

/**
 * Cue's picks as a list page shows them (`cue=`, ticket 347): those listings,
 * in Cue's order, under the same rules as a search page. Published only, a
 * held owner's pages left out (ticket 303), jobs only while they are open
 * (ticket 291), and the same card data. Ids the page cannot show drop out;
 * none left means an empty list, which the page reads as "no picks".
 */
export async function loadListingsByIds(
  ids: readonly string[],
  client?: ListingsClient
): Promise<DiscoveryEntity[]> {
  if (ids.length === 0) return []
  const supabase = client ?? (await createClient())
  const { data } = await supabase
    .from('listings')
    .select(NESTED_SELECT)
    .in('id', [...ids])
    .eq('status', 'published')
    .eq('discover_hold', false)
  const jobsOpen = isFeatureEnabled('jobsOpen')
  const byId = new Map<string, DiscoveryEntity>()
  for (const raw of (data as unknown as RawRow[]) ?? []) {
    if (!jobsOpen && raw.entity_type === 'job') continue
    byId.set(raw.id, mapRow(raw))
  }
  const entities = ids.map((id) => byId.get(id)).filter((e): e is DiscoveryEntity => !!e)
  await attachLevels(supabase, entities)
  await attachIdentityChips(supabase, entities)
  await attachEventStartDates(supabase, entities)
  await attachJobCardData(supabase, entities)
  const {
    data: { user },
  } = await supabase.auth.getUser()
  await attachSavedState(supabase, user?.id, entities)
  return entities
}

/** Ids per RPC call: the hosted API returns at most 1,000 rows (ticket 278). */
export const MATCH_PAGE_SIZE = 1000

/** The most ids the map asks for. The BLACQList has under 1,000 pages today. */
export const MATCH_MAX = 5000

export interface MatchResult {
  /** Every matching listing id, in the grid's order, at most MATCH_MAX. */
  ids: string[]
  /** The same number as the Discover results line for the same params. */
  total: number
  facets?: { groups: FacetGroupData[]; counts: FacetCounts }
  understood?: Understood
  /** Same meanings as on ListingsResult. */
  radiusUnavailable?: boolean
  filtersUnavailable?: boolean
}

/**
 * Every id Discover would show for these params, not one page of them
 * (ticket 345). The map shows these and only these, so the map and the list
 * are one search in two views. Same search input (`searchArgs`), same
 * unknown-slug rule, same fallback and same rescue as queryListings; it
 * skips only what a map has no use for (paid slots, hydration, save state).
 */
export async function matchListingIds(
  params: ListingsParams,
  client?: ListingsClient
): Promise<MatchResult> {
  const supabase = client ?? (await createClient())
  const sort: SortKey =
    params.sort && (SORT_KEYS as string[]).includes(params.sort)
      ? (params.sort as SortKey)
      : 'relevance'
  const wantFacets = !!params.withFacets

  const { params: resolved, unresolved } = await resolveFacetParams(supabase, searchArgs(params))
  if (hasUnresolved(unresolved)) {
    const groups = wantFacets ? await loadAttributeGroups(supabase, params.type) : null
    return {
      ids: [],
      total: 0,
      facets: groups
        ? { groups, counts: { attribute: {}, price: {}, openNow: 0, countsUnavailable: true } }
        : undefined,
    }
  }

  // Every id, page by page, up to `limit` (runRescue asks for fewer).
  const readIds = async (p: ResolvedFacetParams, limit: number, offset: number) => {
    const want = Math.min(limit, MATCH_MAX)
    const ids: string[] = []
    let total = 0
    for (;;) {
      const page = await searchFacetedIds(
        supabase,
        p,
        sort,
        Math.min(MATCH_PAGE_SIZE, want - ids.length),
        offset + ids.length
      )
      if (page.error) return { ids: [], total: 0, error: true }
      if (ids.length === 0) total = page.total
      ids.push(...page.ids)
      if (page.ids.length === 0 || ids.length >= want || ids.length >= total - offset) {
        return { ids, total, error: false }
      }
    }
  }

  const deepFilter = isDeepFilter(resolved)
  const radiusActive = resolved.p_radius_miles !== null
  const [literal, counts, groups] = await Promise.all([
    readIds(resolved, MATCH_MAX, 0),
    wantFacets ? getFacetCounts(supabase, resolved) : Promise.resolve(null),
    wantFacets ? loadAttributeGroups(supabase, params.type) : Promise.resolve(null),
  ])

  // The same resilience as the grid: the legacy query when the RPC is down,
  // except under a filter it cannot read (then "unavailable", never wider).
  const deepRpcFailed = literal.error && deepFilter
  let search: { ids: string[]; total: number } =
    literal.error && !deepFilter
      ? await legacyFacetedIds(supabase, resolved, MATCH_PAGE_SIZE, 0)
      : deepRpcFailed
        ? { ids: [], total: 0 }
        : literal
  let facetCounts = counts

  let understood: Understood | undefined
  if (!literal.error) {
    const rescued = await runRescue({
      resolved,
      literal,
      limit: MATCH_MAX,
      offset: 0,
      run: readIds,
      loadCategories: () => loadRescueCategories(supabase),
    })
    if (rescued) {
      search = { ids: rescued.ids, total: rescued.total }
      understood = rescued.understood
      if (wantFacets) facetCounts = await getFacetCounts(supabase, rescued.params)
    }
  }

  return {
    ids: search.ids,
    total: search.total,
    facets: wantFacets && facetCounts && groups ? { groups, counts: facetCounts } : undefined,
    ...(understood ? { understood } : {}),
    ...(deepRpcFailed ? (radiusActive ? { radiusUnavailable: true } : { filtersUnavailable: true }) : {}),
  }
}
