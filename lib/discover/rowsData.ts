import 'server-only'

import { memberSavedIds } from '@/lib/account/memberReads'
import { recommendCategoryIds } from '@/lib/account/recommend'
import {
  composeCreatorsRow,
  composeRows,
  type DiscoverRow,
  type RowCandidate,
  type RowCategory,
  type RowInterest,
  type RowSave,
} from '@/lib/discover/rows'
import { howYouGetItValues } from '@/lib/listings/howYouGetIt'
import { creatorTabCategoryIds, typeOrFilter } from '@/lib/listings/type-shortcuts'
import { localClock } from '@/lib/notify/clock'
import { readSavedInterests } from '@/lib/onboarding/interests'
import type { createClient } from '@/lib/supabase/server'

// Personalized Discover (ticket 442): the reads for the rows. Each one fails
// quiet to nothing, so a broken read costs a row and never the page. What is
// read here is public (published places, categories) or the person's own saves.
// No plan, Featured or Sponsored column is read, so none can matter.

type Client = Awaited<ReturnType<typeof createClient>>

/** The hosted API's own limit. No city is near it. */
const PLACES_READ = 1000
const CATEGORY_IDS_MAX = 100
/** Newest saves that can lead a More Like row or give a reason. */
const SAVES_READ = 12

export interface RowsPerson {
  /** Null for a visitor, who gets the city's rows only. */
  userId: string | null
  /** The raw value in their account; unknown ones are dropped. */
  interests?: unknown
  city: { id: string; name: string; slug: string } | null
}

const soft = <T,>(p: PromiseLike<T>, empty: T): Promise<T> => Promise.resolve(p).catch(() => empty)

interface PlaceRow {
  id: string
  category_id: string | null
  published_at: string | null
}

/** What the search lists on any tab: published, not on hold or flagged. */
function listed(supabase: Client) {
  return supabase
    .from('listings')
    .select('id, category_id, published_at')
    .eq('status', 'published')
    .eq('flag_status', 'none')
    .eq('discover_hold', false)
    .is('deleted_at', null)
}

/** The Businesses tab's: no creators, events or jobs. */
const places = (supabase: Client) => listed(supabase).not('entity_type', 'in', '(job,event,creator)')

/** The Creators tab's: a creator, or a business in one of that tab's categories. */
async function readCreators(supabase: Client, cityId: string, categories: RowCategory[]): Promise<RowCandidate[]> {
  const { data, error } = await listed(supabase)
    .eq('city_id', cityId)
    .not('entity_type', 'in', '(job,event)')
    .or(typeOrFilter('creator', creatorTabCategoryIds(categories)))
    .order('id')
    .limit(PLACES_READ)
  return error ? [] : ((data ?? []) as PlaceRow[]).map(candidate)
}

const candidate = (r: PlaceRow): RowCandidate => ({
  listingId: r.id,
  categoryId: r.category_id,
  publishedAt: r.published_at,
})

async function readInCity(supabase: Client, cityId: string): Promise<RowCandidate[]> {
  const { data, error } = await places(supabase).eq('city_id', cityId).order('id').limit(PLACES_READ)
  return error ? [] : ((data ?? []) as PlaceRow[]).map(candidate)
}

async function readOnline(supabase: Client, categoryIds: string[]): Promise<RowCandidate[]> {
  if (categoryIds.length === 0) return []
  let query = places(supabase).in('location_type', howYouGetItValues(['online']))
  // The ids go in the address, which has a length limit. Past it, read them all: the rows sort out who fits.
  if (categoryIds.length <= CATEGORY_IDS_MAX) query = query.in('category_id', categoryIds)
  const { data, error } = await query.order('id').limit(PLACES_READ)
  return error ? [] : ((data ?? []) as PlaceRow[]).map(candidate)
}

async function readCategories(supabase: Client): Promise<RowCategory[]> {
  const { data, error } = await supabase.from('categories').select('id, slug, parent_id').eq('is_active', true)
  return error ? [] : ((data ?? []) as RowCategory[])
}

async function readSaves(supabase: Client, userId: string): Promise<RowSave[]> {
  const { data, error } = await supabase
    .from('saves')
    .select('listings!inner(id, name, category_id)')
    .eq('user_id', userId)
    .eq('listings.status', 'published')
    .is('listings.deleted_at', null)
    .not('listings.entity_type', 'in', '(job,event)')
    .order('created_at', { ascending: false })
    .limit(SAVES_READ)
  if (error) return []
  return ((data ?? []) as unknown as { listings: { id: string; name: string; category_id: string | null } | null }[]).flatMap(
    (s) => (s.listings ? [{ listingId: s.listings.id, name: s.listings.name, categoryId: s.listings.category_id }] : [])
  )
}

/** Every category in the group a category belongs to, itself included. */
function groupOf(categoryId: string, categories: readonly RowCategory[]): string[] {
  const own = categories.find((c) => c.id === categoryId)
  if (!own) return []
  const top = own.parent_id ?? own.id
  return categories.filter((c) => c.id === top || c.parent_id === top).map((c) => c.id)
}

const seedFor = (userId: string | null, now: Date) => `${userId ?? 'visitor'}:${localClock(now, null).date}`

/** The Creators tab's one row (ticket 446), or nothing. Never throws. */
export async function loadCreatorRows(
  supabase: Client,
  { userId, city }: Pick<RowsPerson, 'userId' | 'city'>,
  now: Date = new Date()
): Promise<DiscoverRow[]> {
  if (!city) return []
  try {
    const [categories, saved] = await Promise.all([
      soft(readCategories(supabase), []),
      userId ? soft(memberSavedIds(supabase, userId), []) : [],
    ])
    if (categories.length === 0) return []
    const row = composeCreatorsRow({
      seed: seedFor(userId, now),
      city,
      savedIds: new Set(saved),
      creators: await readCreators(supabase, city.id, categories),
    })
    return row ? [row] : []
  } catch {
    return []
  }
}

/** The rows for one person. Never throws. */
export async function loadDiscoverRows(
  supabase: Client,
  person: RowsPerson,
  now: Date = new Date()
): Promise<DiscoverRow[]> {
  const { userId, city } = person
  if (!userId && !city) return []
  try {
    const picked = userId && Array.isArray(person.interests)
      ? readSavedInterests(person.interests, person.interests.length)
      : []
    const [categories, savedList, saves, everyInCity] = await Promise.all([
      soft(readCategories(supabase), []),
      userId ? soft(memberSavedIds(supabase, userId), []) : [],
      userId ? soft(readSaves(supabase, userId), []) : [],
      city ? soft(readInCity(supabase, city.id), []) : [],
    ])
    // Without the tree a creator can't be told from a business, so there are no rows.
    if (categories.length === 0) return []
    const interests: RowInterest[] = picked.map((i) => ({
      label: i.label,
      categoryIds: new Set(recommendCategoryIds([], [i.slug], categories)),
    }))
    const wanted = new Set(interests.flatMap((i) => [...i.categoryIds]))
    for (const s of saves) if (s.categoryId) for (const id of groupOf(s.categoryId, categories)) wanted.add(id)

    // Creators have their own tab, so the Businesses rows leave them out as the list does.
    const creators = new Set(creatorTabCategoryIds(categories))
    const business = (c: RowCandidate) => !c.categoryId || !creators.has(c.categoryId)
    const online = await soft(readOnline(supabase, [...wanted].filter((id) => !creators.has(id))), [])

    return composeRows({
      seed: seedFor(userId, now),
      now,
      city: city ? { name: city.name, slug: city.slug } : null,
      savedIds: new Set([...savedList, ...saves.map((s) => s.listingId)]),
      saves,
      interests,
      categories,
      inCity: everyInCity.filter(business),
      online: online.filter(business),
    })
  } catch {
    return []
  }
}
