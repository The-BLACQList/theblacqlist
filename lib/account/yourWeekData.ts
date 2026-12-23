import 'server-only'

import { eventZone } from '@/lib/events/eventZone'
import { memberHome, memberInterestCategories, memberSavedIds, memberTimezone } from '@/lib/account/memberReads'
import {
  composeWeek,
  eventWhen,
  freshSince,
  weekWindow,
  type WeekCard,
  type WeekInput,
  type YourWeek,
} from '@/lib/account/yourWeek'
import { isFeatureEnabled } from '@/lib/env'
import { lastFullWeekStart } from '@/lib/featured/buckets'
import { resolveMediaPath } from '@/lib/listings/coverImage'
import { dealsAllowed, isLiveDeal, type DealStatus } from '@/lib/listings/deals'
import { loadHappeningNowFeed } from '@/lib/listings/happeningNowFeed'
import { entityLogo } from '@/lib/listings/logo'
import { buildEntityUrl } from '@/lib/listings/url'
import type { createClient } from '@/lib/supabase/server'

// Ticket 381 (My Account H4): the reads for This Week Near You. Each read
// fails quiet: a missing rung beats a broken account page. The page uses the
// member's own session; every table read here is public (published listings,
// live posts and deals, last week's Featured) or their own (saves, prefs).

type Client = Awaited<ReturnType<typeof createClient>>

const READ = 12

interface ListingJoin {
  id: string
  name: string
  slug: string
  entity_type: string
  tier?: string | null
  cover_image_path: string | null
  logo_path: string | null
  trust_tier: string
  category_id: string | null
  city_id: string | null
  categories: { name: string } | null
  cities: { name: string; slug: string; states: { code: string } | null } | null
}

const LISTING_COLS =
  'id, name, slug, entity_type, tier, trust_tier, cover_image_path, logo_path, category_id, city_id, status, deleted_at, categories(name), cities!listings_city_id_fkey(name, slug, states!cities_state_id_fkey(code))'

function card(
  kind: WeekCard['kind'],
  id: string,
  l: ListingJoin,
  fields: { title?: string; byline?: string | null; imageSrc?: string | null; sortAt: number; timezone?: string }
): WeekCard {
  return {
    key: `${kind}:${id}`,
    kind,
    title: fields.title ?? l.name,
    byline: fields.byline === undefined ? (l.categories?.name ?? null) : fields.byline,
    href: buildEntityUrl(l.entity_type, l.cities?.slug, l.slug),
    imageSrc: fields.imageSrc === undefined ? resolveMediaPath(l.cover_image_path) : fields.imageSrc,
    listingId: l.id,
    listingName: l.name,
    logo: entityLogo(l),
    categoryId: l.category_id,
    categoryName: l.categories?.name ?? null,
    sortAt: fields.sortAt,
    ...(fields.timezone ? { timezone: fields.timezone } : {}),
  }
}

async function readEvents(supabase: Client, cityId: string, from: string, until: string) {
  const { data, error } = await supabase
    .from('listing_details_event')
    // Two keys point at listings (the event and its organiser): name the event's.
    .select(`starts_at, timezone, listings!listing_details_event_listing_id_fkey!inner(${LISTING_COLS})`)
    .gte('starts_at', from)
    .lt('starts_at', until)
    .eq('listings.city_id', cityId)
    .eq('listings.status', 'published')
    .is('listings.deleted_at', null)
    .order('starts_at')
    .limit(READ)
  if (error) return []
  return ((data ?? []) as unknown as { starts_at: string; timezone: string | null; listings: ListingJoin | null }[]).flatMap((e) =>
    e.listings
      ? [
          card('event', e.listings.id, e.listings, {
            byline: eventWhen(e.starts_at, e.timezone),
            sortAt: Date.parse(e.starts_at),
            timezone: eventZone(e.timezone),
          }),
        ]
      : []
  )
}

async function readPosts(cityId: string): Promise<WeekCard[]> {
  // The Happening Now strip's own read: the plan limits and the flag apply.
  const strip = await loadHappeningNowFeed({ cityId })
  return strip.map((s) => ({
    key: `post:${s.post.id}`,
    kind: 'post' as const,
    title: s.post.headline,
    byline: s.listing.name,
    href: s.listing.href,
    imageSrc: s.post.imageUrl ?? s.listing.logoUrl,
    listingId: s.listing.id,
    listingName: s.listing.name,
    categoryId: null,
    categoryName: null,
    sortAt: Date.parse(s.post.endsAt),
  }))
}

async function readDeals(supabase: Client, cityId: string, now: Date): Promise<WeekCard[]> {
  if (!isFeatureEnabled('coupons')) return []
  const nowIso = now.toISOString()
  const { data, error } = await supabase
    .from('listing_deals')
    .select(`id, title, starts_at, ends_at, status, listings!inner(${LISTING_COLS})`)
    .eq('status', 'active')
    .lte('starts_at', nowIso)
    .or(`ends_at.is.null,ends_at.gt."${nowIso}"`)
    .eq('listings.city_id', cityId)
    .eq('listings.status', 'published')
    .is('listings.deleted_at', null)
    .not('listings.entity_type', 'in', '(job,event)')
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
          card('deal', d.id, d.listings, {
            title: d.title,
            byline: d.listings.name,
            sortAt: d.ends_at ? Date.parse(d.ends_at) : Number.MAX_SAFE_INTEGER,
          }),
        ]
      : []
  )
}

export async function readFresh(supabase: Client, cityId: string, now: Date): Promise<WeekCard[]> {
  const { data, error } = await supabase
    .from('listings')
    .select(`${LISTING_COLS}, published_at`)
    .eq('city_id', cityId)
    .eq('status', 'published')
    .is('deleted_at', null)
    .not('entity_type', 'in', '(job,event)')
    .gte('published_at', freshSince(now))
    .order('published_at', { ascending: false })
    .limit(READ)
  if (error) return []
  return ((data ?? []) as unknown as (ListingJoin & { published_at: string | null })[]).map((l) =>
    card('new', l.id, l, { sortAt: -Date.parse(l.published_at ?? '') || 0 })
  )
}

export async function readFeatured(supabase: Client, now: Date): Promise<WeekInput['featured']> {
  const { data, error } = await supabase
    .from('featured_awards')
    .select(`score, listings!inner(${LISTING_COLS})`)
    .eq('week_start', lastFullWeekStart(now))
    .eq('listings.status', 'published')
    .is('listings.deleted_at', null)
    .not('listings.entity_type', 'in', '(job,event)')
    .order('score', { ascending: false })
    .limit(30)
  if (error) return []
  return ((data ?? []) as unknown as { score: number | null; listings: ListingJoin | null }[]).flatMap((a, i) =>
    a.listings
      ? [
          {
            ...card('featured', a.listings.id, a.listings, { sortAt: i }),
            cityId: a.listings.city_id,
            cityName: a.listings.cities?.name ?? null,
            stateCode: a.listings.cities?.states?.code ?? null,
          },
        ]
      : []
  )
}

const soft = <T,>(p: Promise<T>, empty: T): Promise<T> => p.catch(() => empty)

type CityReads = Pick<WeekInput, 'events' | 'posts' | 'deals' | 'fresh'>

/**
 * Ticket 384 (H7): the reads every member in a city shares. The Thursday run
 * passes one share for the whole run, so each city (and last week's Featured)
 * is read once, not once a member. The page passes none.
 */
export interface WeekShare {
  cities: Map<string, Promise<CityReads>>
  featured?: Promise<WeekInput['featured']>
}
export const newWeekShare = (): WeekShare => ({ cities: new Map() })

async function readCity(
  supabase: Client,
  cityId: string,
  window: { from: string; until: string },
  now: Date
): Promise<CityReads> {
  const [events, posts, deals, fresh] = await Promise.all([
    soft(readEvents(supabase, cityId, window.from, window.until), []),
    soft(readPosts(cityId), []),
    soft(readDeals(supabase, cityId, now), []),
    soft(readFresh(supabase, cityId, now), []),
  ])
  return { events, posts, deals, fresh }
}

/** This Week Near You for one member. Never throws. */
export async function loadYourWeek(
  supabase: Client,
  userId: string,
  opts: { interests: string[]; now?: Date; share?: WeekShare }
): Promise<YourWeek> {
  const now = opts.now ?? new Date()
  const [home, tz] = await Promise.all([
    soft(memberHome(supabase, userId), { hasPlace: false, city: null }),
    soft(memberTimezone(supabase, userId), null),
  ])
  const window = weekWindow(now, tz)
  const cityId = home.city?.id ?? null
  const share = opts.share
  const cityReads = (): Promise<CityReads> => {
    if (!cityId) return Promise.resolve({ events: [], posts: [], deals: [], fresh: [] })
    // The window's end and the zone shape the events and their bylines.
    const key = `${cityId}|${window.until}|${tz ?? ''}`
    const hit = share?.cities.get(key)
    if (hit) return hit
    const read = readCity(supabase, cityId, window, now)
    share?.cities.set(key, read)
    return read
  }
  const featuredRead = () => soft(readFeatured(supabase, now), [])
  const [{ events, posts, deals, fresh }, featured, savedIds, interestCategoryIds] = await Promise.all([
    cityReads(),
    share ? (share.featured ??= featuredRead()) : featuredRead(),
    soft(memberSavedIds(supabase, userId), []),
    soft(memberInterestCategories(supabase, opts.interests), new Set<string>()),
  ])
  return composeWeek({
    userId,
    city: home.city,
    hasPlace: home.hasPlace,
    window,
    events,
    posts,
    deals,
    fresh,
    featured,
    savedIds: new Set(savedIds),
    interestCategoryIds,
  })
}
