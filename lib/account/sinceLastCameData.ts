import 'server-only'

import { homeCityFor } from '@/lib/account/homePlace'
import {
  composeSince,
  NEW_PLACES_MAX,
  sinceLabel,
  visitWindow,
  type SinceItem,
  type SinceLastCame,
  type VisitRow,
} from '@/lib/account/sinceLastCame'
import { readInterestCategories, readTimezone } from '@/lib/account/yourWeekData'
import { isFeatureEnabled } from '@/lib/env'
import { dealsAllowed, isLiveDeal, type DealStatus } from '@/lib/listings/deals'
import { POST_ROW_COLS, postsSince, type PostRow } from '@/lib/listings/savedPosts'
import { buildEntityUrl } from '@/lib/listings/url'
import { cleanTimezone, FALLBACK_TIMEZONE } from '@/lib/notify/timezone'
import type { createClient, createServiceClient } from '@/lib/supabase/server'

// Ticket 382 (My Account H5): the reads for Since You Last Came. The page
// reads with the member's own session (their visit row, their saves, public
// posts, deals, events and listings). Only bumpVisit writes, with the service
// role, after the response. Every read fails quiet, and a missing
// account_visits table reads as a first visit, so the block works before the
// migration lands.

type Client = Awaited<ReturnType<typeof createClient>>
type Service = ReturnType<typeof createServiceClient>

/** The newest saves count; enough for anyone, short enough for one query. */
const SAVED_MAX = 200
const READ = 20

interface ListingJoin {
  id: string
  name: string
  slug: string
  entity_type: string
  tier?: string | null
  cities: { slug: string } | null
}

const soft = <T,>(p: PromiseLike<T>, empty: T): Promise<T> => Promise.resolve(p).then((v) => v, () => empty)

async function readVisit(supabase: Client, userId: string): Promise<VisitRow | null> {
  const { data, error } = await supabase
    .from('account_visits' as never)
    .select('seen_at, window_from')
    .eq('user_id', userId)
    .maybeSingle()
  if (error || !data) return null
  return data as unknown as VisitRow
}

async function readSavedIds(supabase: Client, userId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('saves')
    .select('listing_id')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(SAVED_MAX)
  if (error) return []
  return [...new Set((data ?? []).map((s) => s.listing_id).filter((id): id is string => !!id))]
}

async function readPosts(supabase: Client, savedIds: string[], from: Date, now: Date): Promise<SinceItem[]> {
  if (savedIds.length === 0 || !isFeatureEnabled('happeningNow')) return []
  const nowIso = now.toISOString()
  // Every live post on those pages: the plan's cap counts the older ones too.
  const { data, error } = await supabase
    .from('listing_posts')
    .select(POST_ROW_COLS)
    .in('listing_id', savedIds)
    .eq('status', 'active')
    .lte('starts_at', nowIso)
    .gt('ends_at', nowIso)
    .eq('listings.status', 'published')
    .is('listings.deleted_at', null)
    .not('listings.entity_type', 'in', '(job,event)')
    .limit(100)
  if (error) return []
  return postsSince((data ?? []) as unknown as PostRow[], from, now).map((p) => ({
    key: `post:${p.id}`,
    kind: 'post' as const,
    title: p.headline,
    byline: p.businessName,
    href: p.href,
    listingId: p.listingId,
    at: Date.parse(p.startsAt),
  }))
}

async function readDeals(supabase: Client, savedIds: string[], from: Date, now: Date): Promise<SinceItem[]> {
  if (savedIds.length === 0 || !isFeatureEnabled('coupons')) return []
  const nowIso = now.toISOString()
  const { data, error } = await supabase
    .from('listing_deals')
    .select(
      'id, title, starts_at, ends_at, status, listing_id, listings!inner(id, name, slug, entity_type, tier, status, deleted_at, cities!listings_city_id_fkey(slug))'
    )
    .in('listing_id', savedIds)
    .eq('status', 'active')
    .gte('starts_at', from.toISOString())
    .lte('starts_at', nowIso)
    .eq('listings.status', 'published')
    .is('listings.deleted_at', null)
    .limit(READ)
  if (error) return []
  const rows = (data ?? []) as unknown as {
    id: string
    title: string
    starts_at: string
    ends_at: string | null
    status: DealStatus
    listings: ListingJoin | null
  }[]
  return rows.flatMap((d) =>
    d.listings && dealsAllowed(d.listings.tier) && isLiveDeal(d, now)
      ? [
          {
            key: `deal:${d.id}`,
            kind: 'deal' as const,
            title: d.title,
            byline: d.listings.name,
            href: buildEntityUrl(d.listings.entity_type, d.listings.cities?.slug, d.listings.slug),
            listingId: d.listings.id,
            at: Date.parse(d.starts_at),
          },
        ]
      : []
  )
}

/** Upcoming events, put up since `from` by an organiser the member saved. */
async function readEvents(supabase: Client, savedIds: string[], from: Date, now: Date): Promise<SinceItem[]> {
  if (savedIds.length === 0) return []
  const { data, error } = await supabase
    .from('listing_details_event')
    .select(
      'organizer_listing_id, starts_at, listings!listing_details_event_listing_id_fkey!inner(id, name, slug, entity_type, status, deleted_at, published_at, cities!listings_city_id_fkey(slug))'
    )
    .in('organizer_listing_id', savedIds)
    .gte('starts_at', now.toISOString())
    .gte('listings.published_at', from.toISOString())
    .eq('listings.status', 'published')
    .is('listings.deleted_at', null)
    .limit(READ)
  if (error) return []
  const rows = (data ?? []) as unknown as {
    organizer_listing_id: string
    listings: (ListingJoin & { published_at: string | null }) | null
  }[]
  // Grouped under the organiser, so two events from one organiser count as theirs.
  const { data: orgs } = await supabase
    .from('listings')
    .select('id, name')
    .in('id', [...new Set(rows.map((r) => r.organizer_listing_id))])
  const orgName = new Map(((orgs ?? []) as { id: string; name: string }[]).map((o) => [o.id, o.name]))
  return rows.flatMap((e) =>
    e.listings
      ? [
          {
            key: `event:${e.listings.id}`,
            kind: 'event' as const,
            title: e.listings.name,
            byline: orgName.get(e.organizer_listing_id) ?? e.listings.name,
            href: buildEntityUrl(e.listings.entity_type, e.listings.cities?.slug, e.listings.slug),
            listingId: e.organizer_listing_id,
            at: Date.parse(e.listings.published_at ?? '') || 0,
          },
        ]
      : []
  )
}

/** Up to two businesses new in the member's city that match their interests, not saved. */
async function readNewPlaces(
  supabase: Client,
  cityId: string,
  categoryIds: Set<string>,
  savedIds: string[],
  from: Date
): Promise<SinceItem[]> {
  if (categoryIds.size === 0) return []
  const { data, error } = await supabase
    .from('listings')
    .select('id, name, slug, entity_type, published_at, categories(name), cities!listings_city_id_fkey(slug)')
    .eq('city_id', cityId)
    .eq('status', 'published')
    .is('deleted_at', null)
    .not('entity_type', 'in', '(job,event)')
    .in('category_id', [...categoryIds])
    .gte('published_at', from.toISOString())
    .order('published_at', { ascending: false })
    .limit(10)
  if (error) return []
  const saved = new Set(savedIds)
  return ((data ?? []) as unknown as (ListingJoin & { published_at: string | null; categories: { name: string } | null })[])
    .filter((l) => !saved.has(l.id))
    .slice(0, NEW_PLACES_MAX)
    .map((l) => ({
      key: `new:${l.id}`,
      kind: 'new' as const,
      title: l.name,
      byline: l.categories?.name ?? 'New on The BLACQList',
      href: buildEntityUrl(l.entity_type, l.cities?.slug, l.slug),
      listingId: l.id,
      at: Date.parse(l.published_at ?? '') || 0,
    }))
}

/** Since You Last Came for one member. Never throws. Does not write. */
export async function loadSinceLastCame(
  supabase: Client,
  userId: string,
  opts: { interests: string[]; now?: Date }
): Promise<SinceLastCame> {
  const now = opts.now ?? new Date()
  const [visit, savedIds, home, tz, categoryIds] = await Promise.all([
    soft(readVisit(supabase, userId), null),
    soft(readSavedIds(supabase, userId), []),
    soft(homeCityFor(supabase, userId), { hasPlace: false, city: null }),
    soft(readTimezone(supabase, userId), null),
    soft(readInterestCategories(supabase, opts.interests), new Set<string>()),
  ])
  const window = visitWindow(visit, now)
  const [posts, deals, events, fresh] = await Promise.all([
    soft(readPosts(supabase, savedIds, window.from, now), []),
    soft(readDeals(supabase, savedIds, window.from, now), []),
    soft(readEvents(supabase, savedIds, window.from, now), []),
    home.city ? soft(readNewPlaces(supabase, home.city.id, categoryIds, savedIds, window.from), []) : [],
  ])
  return {
    from: window.from.toISOString(),
    firstVisit: window.firstVisit,
    label: sinceLabel(window.from, window.firstVisit, cleanTimezone(tz) ?? FALLBACK_TIMEZONE),
    items: composeSince([...posts, ...deals, ...events, ...fresh]),
  }
}

/**
 * Moves the window on: call after the page renders. Back within 30 minutes
 * keeps the same window; otherwise the next visit starts from this one.
 * Fails quiet (a missing table included).
 */
export async function bumpVisit(service: Service, userId: string, now: Date = new Date()): Promise<void> {
  try {
    const { data } = await service
      .from('account_visits' as never)
      .select('seen_at, window_from')
      .eq('user_id', userId)
      .maybeSingle()
    const { next } = visitWindow((data as unknown as VisitRow | null) ?? null, now)
    await service.from('account_visits' as never).upsert({ user_id: userId, ...next } as never, { onConflict: 'user_id' })
  } catch {
    // The block still works; the window just doesn't move this time.
  }
}
