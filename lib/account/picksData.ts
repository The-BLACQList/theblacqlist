import 'server-only'

import { memberHome, memberSavedIds, memberTimezone } from '@/lib/account/memberReads'
import { ANCHORS, composePicks, type PickAnchor, type PickInterest, type PickPlace, type PicksResult } from '@/lib/account/picks'
import { homeCityFirst, recommendCategoryIds, type CategoryRow } from '@/lib/account/recommend'
import { weekWindow, type WeekCard } from '@/lib/account/yourWeek'
import { readFeatured, readFresh } from '@/lib/account/yourWeekData'
import { ANALYTICS_EVENTS } from '@/lib/analytics/constants'
import { resolveMediaPath } from '@/lib/listings/coverImage'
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
const POPULAR_READ = 12

interface ListingRow {
  id: string
  name: string
  slug: string
  entity_type: string
  cover_image_path: string | null
  category_id: string | null
  city_id: string | null
  categories: { name: string } | null
  cities: { name: string; slug: string } | null
}

const LISTING_COLS =
  'id, name, slug, entity_type, cover_image_path, category_id, city_id, categories(name), cities!listings_city_id_fkey(name, slug)'

function place(l: ListingRow): PickPlace {
  return {
    listingId: l.id,
    name: l.name,
    href: buildEntityUrl(l.entity_type, l.cities?.slug, l.slug),
    imageSrc: resolveMediaPath(l.cover_image_path),
    categoryId: l.category_id,
    categoryName: l.categories?.name ?? null,
    cityName: l.cities?.name ?? null,
  }
}

function fromWeekCard(c: WeekCard, cityName: string | null): PickPlace {
  return {
    listingId: c.listingId,
    name: c.listingName,
    href: c.href,
    imageSrc: c.imageSrc,
    categoryId: c.categoryId,
    categoryName: c.categoryName,
    cityName,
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

async function readByCategory(supabase: Client, categoryIds: string[], cityId: string | null): Promise<PickPlace[]> {
  if (categoryIds.length === 0) return []
  const { data, error } = await listings(supabase)
    .in('category_id', categoryIds)
    .order('save_count', { ascending: false })
    .limit(CATEGORY_READ)
  if (error) return []
  return homeCityFirst((data ?? []) as unknown as ListingRow[], cityId, CATEGORY_READ).map(place)
}

async function readPopular(supabase: Client, cityId: string | null): Promise<PickPlace[]> {
  let q = listings(supabase)
  if (cityId) q = q.eq('city_id', cityId)
  const { data, error } = await q.order('save_count', { ascending: false }).limit(POPULAR_READ)
  if (error) return []
  return ((data ?? []) as unknown as ListingRow[]).map(place)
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
      isoWeek: weekWindow(now, tz).isoWeek,
      city,
      savedIds,
      saved,
      viewed,
      interests,
      byCategory,
      fresh: fresh.map((c) => fromWeekCard(c, city?.name ?? null)),
      popular,
      featured: featured.map((c) => fromWeekCard(c, city && c.cityId === city.id ? city.name : null)),
    })
  } catch {
    return { cover: null, more: [] }
  }
}
