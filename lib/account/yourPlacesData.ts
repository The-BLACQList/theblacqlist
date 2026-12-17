import 'server-only'

import { loadSinceLastCame } from '@/lib/account/sinceLastCameData'
import { composeYourPlaces, PLACES_ROW, type SavedPlace, type YourPlaces } from '@/lib/account/yourPlaces'
import { resolveMediaPath } from '@/lib/listings/coverImage'
import { buildEntityUrl } from '@/lib/listings/url'
import type { createClient } from '@/lib/supabase/server'

// Ticket 388 (My Account round 2): the reads for Your Places, Updated. The
// member's own saves and public listings, with their own session; the news is
// Since You Last Came (382), read the same way. Never throws: a failed read
// shows fewer cards, never a broken page. Does not write: the page moves the
// visit window on after the response (bumpVisit), as before.

type Client = Awaited<ReturnType<typeof createClient>>

/** One more than the row, so a place with news can lead and the row stays full. */
const SAVED_READ = PLACES_ROW + 2

interface ListingRow {
  id: string
  name: string
  slug: string
  entity_type: string
  cover_image_path: string | null
  categories: { name: string } | null
  cities: { name: string; slug: string } | null
}

const LISTING_COLS =
  'id, name, slug, entity_type, cover_image_path, categories(name), cities!listings_city_id_fkey(name, slug)'

function place(l: ListingRow): SavedPlace {
  return {
    listingId: l.id,
    name: l.name,
    href: buildEntityUrl(l.entity_type, l.cities?.slug, l.slug),
    imageSrc: resolveMediaPath(l.cover_image_path),
    categoryName: l.categories?.name ?? null,
    cityName: l.cities?.name ?? null,
  }
}

async function readSavedPlaces(supabase: Client, userId: string): Promise<SavedPlace[]> {
  const { data, error } = await supabase
    .from('saves')
    .select(`listings!inner(${LISTING_COLS}, status, deleted_at)`)
    .eq('user_id', userId)
    .eq('listings.status', 'published')
    .is('listings.deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(SAVED_READ)
  if (error) return []
  return ((data ?? []) as unknown as { listings: ListingRow | null }[]).flatMap((s) => (s.listings ? [place(s.listings)] : []))
}

/** Saved places with news that were saved before the newest few. */
async function readPlacesById(supabase: Client, ids: string[]): Promise<SavedPlace[]> {
  if (ids.length === 0) return []
  const { data, error } = await supabase
    .from('listings')
    .select(LISTING_COLS)
    .in('id', ids)
    .eq('status', 'published')
    .is('deleted_at', null)
  if (error) return []
  return ((data ?? []) as unknown as ListingRow[]).map(place)
}

const soft = <T,>(p: Promise<T>, empty: T): Promise<T> => p.catch(() => empty)

/** Your Places, Updated for one member. Never throws. */
export async function loadYourPlaces(
  supabase: Client,
  userId: string,
  opts: { interests: string[]; now?: Date }
): Promise<YourPlaces> {
  const [saved, since] = await Promise.all([
    soft(readSavedPlaces(supabase, userId), []),
    soft(loadSinceLastCame(supabase, userId, { interests: opts.interests, now: opts.now }), null),
  ])
  const items = (since?.items ?? []).filter((i) => i.kind !== 'new')
  const have = new Set(saved.map((p) => p.listingId))
  const missing = [...new Set(items.map((i) => i.listingId).filter((id) => !have.has(id)))]
  const older = await soft(readPlacesById(supabase, missing), [])
  try {
    return composeYourPlaces([...saved, ...older], items, since?.label ?? null)
  } catch {
    return { places: [], updated: 0, label: null }
  }
}
