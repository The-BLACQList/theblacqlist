import 'server-only'

import { composeBecause, composeViewed, type LookedAt, type LookedPlace } from '@/lib/account/lookedAt'
import { memberHome, memberSavedIds } from '@/lib/account/memberReads'
import { ANALYTICS_EVENTS } from '@/lib/analytics/constants'
import { resolveMediaPath } from '@/lib/listings/coverImage'
import { entityLogo } from '@/lib/listings/logo'
import { buildEntityUrl } from '@/lib/listings/url'
import type { createClient } from '@/lib/supabase/server'

// Ticket 389 (My Account round 2): the reads for Pick Up Where You Left Off and
// Because You Looked at {X}. Their own page views and saves, and public
// listings, with their own session. Never throws: a failed read drops the row.

type Client = Awaited<ReturnType<typeof createClient>>

const VIEW_WINDOW_DAYS = 14
const DAY_MS = 24 * 60 * 60 * 1000
const VIEWS_READ = 30
const SIMILAR_READ = 24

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
  owner_user_id: string | null
  categories: { name: string } | null
  cities: { name: string; slug: string } | null
}

const LISTING_COLS =
  'id, name, slug, entity_type, trust_tier, cover_image_path, logo_path, category_id, city_id, owner_user_id, categories(name), cities!listings_city_id_fkey(name, slug)'

function place(l: ListingRow): LookedPlace {
  return {
    listingId: l.id,
    name: l.name,
    href: buildEntityUrl(l.entity_type, l.cities?.slug, l.slug),
    imageSrc: resolveMediaPath(l.cover_image_path),
    logo: entityLogo(l),
    categoryId: l.category_id,
    categoryName: l.categories?.name ?? null,
    cityId: l.city_id,
    cityName: l.cities?.name ?? null,
    ownerUserId: l.owner_user_id,
  }
}

/** Published places, no job posts. */
function listings(supabase: Client) {
  return supabase.from('listings').select(LISTING_COLS).eq('status', 'published').is('deleted_at', null).neq('entity_type', 'job')
}

async function readViewedIds(supabase: Client, userId: string, now: Date): Promise<string[]> {
  const since = new Date(now.getTime() - VIEW_WINDOW_DAYS * DAY_MS).toISOString()
  const { data, error } = await supabase
    .from('analytics_events')
    .select('entity_id')
    .eq('user_id', userId)
    .eq('event_name', ANALYTICS_EVENTS.PAGE_VIEW)
    .eq('entity_type', 'listing')
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(VIEWS_READ)
  if (error) return []
  return [...new Set((data ?? []).map((e) => e.entity_id).filter((id): id is string => !!id))]
}

async function readPlaces(supabase: Client, ids: string[]): Promise<LookedPlace[]> {
  if (ids.length === 0) return []
  const { data, error } = await listings(supabase).in('id', ids)
  if (error) return []
  return ((data ?? []) as unknown as ListingRow[]).map(place)
}

async function readSimilar(supabase: Client, categoryId: string): Promise<LookedPlace[]> {
  const { data, error } = await listings(supabase)
    .eq('category_id', categoryId)
    .neq('entity_type', 'event')
    .order('save_count', { ascending: false })
    .limit(SIMILAR_READ)
  if (error) return []
  return ((data ?? []) as unknown as ListingRow[]).map(place)
}

const soft = <T,>(p: Promise<T>, empty: T): Promise<T> => p.catch(() => empty)

/** Both rows for one member. `exclude`: this week's picks, so a place shows once on the page. */
export async function loadLookedAt(
  supabase: Client,
  userId: string,
  opts: { exclude?: ReadonlySet<string>; now?: Date } = {}
): Promise<LookedAt> {
  const now = opts.now ?? new Date()
  const [ids, savedList, home] = await Promise.all([
    soft(readViewedIds(supabase, userId, now), []),
    soft(memberSavedIds(supabase, userId), []),
    soft(memberHome(supabase, userId), { hasPlace: false, city: null }),
  ])
  const savedIds = new Set(savedList)
  const viewed = composeViewed(ids, await soft(readPlaces(supabase, ids), []), { userId, savedIds })
  const anchor = viewed[0]
  const similar = anchor?.categoryId ? await soft(readSimilar(supabase, anchor.categoryId), []) : []
  const exclude = new Set([...ids, ...savedIds, ...(opts.exclude ?? [])])
  return {
    viewed,
    because: composeBecause(anchor, similar, { userId, homeCityId: home.city?.id ?? null, exclude }),
  }
}
