import { isFeatureEnabled } from '@/lib/env'
import type { ListingsClient } from '@/lib/listings/query'
import { readAllRows } from '@/lib/supabase/read-all'

interface Row {
  id: string
  cities: { slug: string } | null
  listing_details_business: { lat: number | null; lng: number | null } | null
}

/**
 * Every published page the map can't draw (ticket 438): the opposite of what
 * GET /api/map/listings keeps, behind the same guards. Null when the read
 * fails, so the map says nothing rather than a wrong number.
 */
export async function readNoPoint(
  supabase: ListingsClient
): Promise<{ id: string; citySlug: string | null }[] | null> {
  const jobsOpen = isFeatureEnabled('jobsOpen')
  const { data, error } = await readAllRows<Row>((afterId, limit) => {
    let q = supabase
      .from('listings')
      .select('id, cities!listings_city_id_fkey(slug), listing_details_business(lat, lng)', {
        count: 'exact',
      })
      .eq('status', 'published')
      .eq('discover_hold', false)
      .is('deleted_at', null)
      .eq('flag_status', 'none')
    if (!jobsOpen) q = q.neq('entity_type', 'job')
    return q
      .gt('id', afterId)
      .order('id', { ascending: true })
      .limit(limit) as unknown as PromiseLike<{
      data: Row[] | null
      error: { message: string } | null
      count: number | null
    }>
  })
  if (error) return null
  return data
    .filter((row) => {
      const d = row.listing_details_business
      return !(d && typeof d.lat === 'number' && typeof d.lng === 'number')
    })
    .map((row) => ({ id: row.id, citySlug: row.cities?.slug ?? null }))
}
