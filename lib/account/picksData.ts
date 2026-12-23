import 'server-only'

import { memberHome, memberSavedIds, memberTimezone } from '@/lib/account/memberReads'
import { ANCHORS, composePicks, pickWeekOf, type PickAnchor, type PickInterest, type PickPlace, type PicksResult } from '@/lib/account/picks'
import { joinHomeCity, recommendCategoryIds, type CategoryRow } from '@/lib/account/recommend'
import type { WeekCard } from '@/lib/account/yourWeek'
import { readFeatured, readFresh } from '@/lib/account/yourWeekData'
import { ANALYTICS_EVENTS } from '@/lib/analytics/constants'
import { resolveMediaPath } from '@/lib/listings/coverImage'
import { entityLogo } from '@/lib/listings/logo'
import { buildEntityUrl } from '@/lib/listings/url'
import { readSavedInterests } from '@/lib/onboarding/interests'
import type { createClient } from '@/lib/supabase/server'

// Ticket 385 (My Account round 2): the reads for Picked for You This Week.
// Each read fails quiet: a missing reason beats a broken account page. The
// page uses the member's own session; every table read here is public
// (published listings, last week's Featured) or their own (saves, page views).

type Client = Awaited<ReturnType<typeof createClient>>

const VIEW_WINDOW_DAYS = 14
const DAY_MS = 24 * 60 * 60 * 1000
const CATEGORY_READ = 60
/** The home city's own read (473): more than any city has in a member's categories today. */
const HOME_CATEGORY_READ = 200
const POPULAR_READ = 12

interface ListingRow {
  id: string
  name: string
  slug: string
  entity_type: string
  cover_image_path: string | null
  logo_path: string | null
  trust_tier: string
  category_id: string | null
  city_id: string | null
  categories: { name: string } | null
  cities: { name: string; slug: string; states: { code: string } | null } | null
}

const LISTING_COLS =
  'id, name, slug, entity_type, trust_tier, cover_image_path, logo_path, category_id, city_id, categories(name), cities!listings_city_id_fkey(name, slug, states!cities_state_id_fkey(code))'

function place(l: ListingRow): PickPlace {
  return {
    listingId: l.id,
    name: l.name,
    href: buildEntityUrl(l.entity_type, l.cities?.slug, l.slug),
    imageSrc: resolveMediaPath(l.cover_image_path),
    logo: entityLogo(l),
    categoryId: l.category_id,
    categoryName: l.categories?.name ?? null,
    cityName: l.cities?.name ?? null,
    cityId: l.city_id,
    stateCode: l.cities?.states?.code ?? null,
  }
}

function fromWeekCard(
  c: WeekCard,
  city: { cityId: string | null; cityName?: string | null; stateCode?: string | null }
): PickPlace {
  return {
    listingId: c.listingId,
    name: c.listingName,
    href: c.href,
    imageSrc: c.imageSrc,
    logo: c.logo ?? null,
    categoryId: c.categoryId,
    categoryName: c.categoryName,
    cityId: city.cityId,
    cityName: city.cityName ?? null,
    stateCode: city.stateCode ?? null,
  }
}

/** Published places that can be picked: no jobs, no events. */
function listings(supabase: Client) {
  return supabase
    .from('listings')
    .select(LISTING_COLS)
    .eq('status', 'published')
    .is('deleted_at', null)
    .not('entity_type', 'in', '(job,event)')
}

async function readSavedAnchors(supabase: Client, userId: string): Promise<PickAnchor[]> {
  const { data, error } = await supabase
    .from('saves')
    .select('listings!inner(id, name, category_id)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(ANCHORS)
  if (error) return []
  return ((data ?? []) as unknown as { listings: { id: string; name: string; category_id: string | null } | null }[]).flatMap(
    (s) => (s.listings ? [{ listingId: s.listings.id, name: s.listings.name, categoryId: s.listings.category_id }] : [])
  )
}

/** Places they looked at in the last 14 days, newest first, not saved and not their own. */
async function readViewedAnchors(
  supabase: Client,
  userId: string,
  savedIds: ReadonlySet<string>,
  now: Date
): Promise<PickAnchor[]> {
  const since = new Date(now.getTime() - VIEW_WINDOW_DAYS * DAY_MS).toISOString()
  const { data: events, error } = await supabase
    .from('analytics_events')
    .select('entity_id')
    .eq('user_id', userId)
    .eq('event_name', ANALYTICS_EVENTS.PAGE_VIEW)
    .eq('entity_type', 'listing')
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(20)
  if (error) return []
  const ids = [...new Set((events ?? []).map((e) => e.entity_id).filter((id): id is string => !!id && !savedIds.has(id)))]
  if (ids.length === 0) return []
  const { data, error: listErr } = await supabase
    .from('listings')
    .select('id, name, category_id, owner_user_id')
    .in('id', ids)
    .eq('status', 'published')
    .is('deleted_at', null)
  if (listErr) return []
  const byId = new Map(
    ((data ?? []) as { id: string; name: string; category_id: string | null; owner_user_id: string | null }[]).map((l) => [l.id, l])
  )
  return ids.flatMap((id) => {
    const l = byId.get(id)
    return l && l.owner_user_id !== userId ? [{ listingId: l.id, name: l.name, categoryId: l.category_id }] : []
  }).slice(0, ANCHORS)
}

async function readCategories(supabase: Client): Promise<CategoryRow[]> {
  const { data, error } = await supabase.from('categories').select('id, slug, parent_id').eq('is_active', true)
  return error ? [] : ((data ?? []) as CategoryRow[])
}

/**
 * The most saved places a query finds, and the home city's own on top (473).
 * A read that fails is left out, and the other still counts.
 */
async function readHomeAndAway(
  query: () => ReturnType<typeof listings>,
  cityId: string | null,
  limits: { home: number; everywhere: number }
): Promise<PickPlace[]> {
  const top = (q: ReturnType<typeof listings>, n: number) => q.order('save_count', { ascending: false }).limit(n)
  const [home, everywhere] = await Promise.all([
    cityId ? top(query().eq('city_id', cityId), limits.home) : Promise.resolve({ data: [], error: null }),
    top(query(), limits.everywhere),
  ])
  const rows = (r: { data: unknown; error: unknown }) => (r.error ? [] : ((r.data ?? []) as ListingRow[]))
  return joinHomeCity(rows(home), rows(everywhere), cityId, limits.home + limits.everywhere).map(place)
}

async function readByCategory(supabase: Client, categoryIds: string[], cityId: string | null): Promise<PickPlace[]> {
  if (categoryIds.length === 0) return []
  return readHomeAndAway(() => listings(supabase).in('category_id', categoryIds), cityId, {
    home: HOME_CATEGORY_READ,
    everywhere: CATEGORY_READ,
  })
}

/** Popular everywhere is there for a city with fewer than five places of its own. */
async function readPopular(supabase: Client, cityId: string | null): Promise<PickPlace[]> {
  return readHomeAndAway(() => listings(supabase), cityId, { home: POPULAR_READ, everywhere: POPULAR_READ })
}

const soft = <T,>(p: Promise<T>, empty: T): Promise<T> => p.catch(() => empty)

/** Picked for You This Week for one member. Never throws. */
export async function loadPicks(
  supabase: Client,
  userId: string,
  opts: { interests: string[]; now?: Date }
): Promise<PicksResult> {
  const now = opts.now ?? new Date()
  const [home, tz, savedList, saved, categories] = await Promise.all([
    soft(memberHome(supabase, userId), { hasPlace: false, city: null }),
    soft(memberTimezone(supabase, userId), null),
    soft(memberSavedIds(supabase, userId), []),
    soft(readSavedAnchors(supabase, userId), []),
    opts.interests.length > 0 ? soft(readCategories(supabase), []) : Promise.resolve([]),
  ])
  const savedIds = new Set(savedList)
  const city = home.city ? { id: home.city.id, name: home.city.name } : null
  const viewed = await soft(readViewedAnchors(supabase, userId, savedIds, now), [])

  const interests: PickInterest[] = readSavedInterests(opts.interests, opts.interests.length).map((i) => ({
    label: i.label,
    categoryIds: new Set(recommendCategoryIds([], [i.slug], categories)),
  }))
  const categoryIds = new Set<string>()
  for (const a of [...saved, ...viewed].slice(0, ANCHORS * 2)) if (a.categoryId) categoryIds.add(a.categoryId)
  for (const i of interests) for (const id of i.categoryIds) categoryIds.add(id)

  const [byCategory, popular, fresh, featured] = await Promise.all([
    soft(readByCategory(supabase, [...categoryIds], city?.id ?? null), []),
    soft(readPopular(supabase, city?.id ?? null), []),
    city ? soft(readFresh(supabase, city.id, now), []) : Promise.resolve([]),
    soft(readFeatured(supabase, now), []),
  ])

  try {
    return composePicks({
      userId,
      isoWeek: pickWeekOf(now, tz),
      city,
      savedIds,
      saved,
      viewed,
      interests,
      byCategory,
      fresh: fresh.map((c) => fromWeekCard(c, { cityId: city?.id ?? null, cityName: city?.name })),
      popular,
      featured: featured.map((c) => fromWeekCard(c, c)),
    })
  } catch {
    return { cover: null, more: [] }
  }
}
