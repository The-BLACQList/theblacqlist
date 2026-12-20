import 'server-only'

import { cache } from 'react'

import { chooseStartPlaces, SHIPS_ANYWHERE, type StartPlace } from '@/lib/account/refresh/member'
import { LOCATION_TYPE_META, type LocationType } from '@/lib/constants/listing'
import { resolveMediaPath } from '@/lib/listings/coverImage'
import { buildEntityUrl } from '@/lib/listings/url'
import type { createClient } from '@/lib/supabase/server'

// Ticket 410: A Few Places to Start, for a member with no city yet. Published
// pages that ship anywhere, most saved first. Public rows only; fails quiet.

type Client = Awaited<ReturnType<typeof createClient>>

const READ = 24

interface Row {
  id: string
  name: string
  slug: string
  entity_type: string
  location_type: string | null
  cover_image_path: string | null
  category_id: string | null
  categories: { name: string } | null
  cities: { slug: string } | null
}

export const loadStartPlaces = cache(async (supabase: Client): Promise<StartPlace[]> => {
  const { data, error } = await supabase
    .from('listings')
    .select(
      'id, name, slug, entity_type, location_type, cover_image_path, category_id, categories(name), cities!listings_city_id_fkey(slug)'
    )
    .eq('status', 'published')
    .is('deleted_at', null)
    .not('entity_type', 'in', '(job,event)')
    .in('location_type', [...SHIPS_ANYWHERE])
    .order('save_count', { ascending: false })
    .limit(READ)
  if (error) return []
  const rows = ((data ?? []) as unknown as Row[]).map((l) => ({
    listingId: l.id,
    name: l.name,
    // The link can carry a city slug; the card never shows one.
    href: buildEntityUrl(l.entity_type, l.cities?.slug, l.slug),
    imageSrc: resolveMediaPath(l.cover_image_path),
    categoryId: l.category_id,
    categoryName: l.categories?.name ?? null,
    how: LOCATION_TYPE_META[l.location_type as LocationType]?.label ?? 'Online Only',
  }))
  return chooseStartPlaces(rows)
})
