import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { resolveCoverImage } from '@/lib/listings/coverImage'
import { buildEntityUrl } from '@/lib/listings/url'
import { hasLogoPin } from '@/lib/map/rankListings'
import { isFeatureEnabled } from '@/lib/env'
import { readAllRows } from '@/lib/supabase/read-all'

export const revalidate = 900

interface Row {
  id: string
  name: string
  slug: string
  entity_type: string
  trust_tier: string
  tier: string | null
  logo_path: string | null
  ownership_label: string
  avg_rating: number | null
  review_count: number
  is_featured: boolean
  is_sponsored: boolean
  cover_image_path: string | null
  categories: { name: string; slug: string } | null
  cities: { slug: string; name: string; states: { code: string } | null } | null
  listing_details_business: {
    lat: number | null
    lng: number | null
    hours: unknown
    price_range: string | null
    address_line_1: string | null
    city_text: string | null
    state: string | null
    zip: string | null
  } | null
}

const MAP_SELECT =
  'id, name, slug, entity_type, trust_tier, tier, logo_path, ownership_label, avg_rating, review_count, is_featured, is_sponsored, cover_image_path, categories!listings_category_id_fkey(name, slug), cities!listings_city_id_fkey(slug, name, states!cities_state_id_fkey(code)), listing_details_business(lat, lng, hours, price_range, address_line_1, city_text, state, zip)'

/**
 * All published, geocoded listings as GeoJSON for the map explore page.
 * Every page is read, past the API's 1,000-row cap (ticket 344); the client
 * filters and clusters, and a bbox RPC comes only when scale demands it.
 * Photo URLs ship only for verified/certified listings, or for every page with
 * a cover once the Discover refresh is on. Ticket 244: the logo
 * pin is a paid look (Starter and up), sent as `logoPin`; which pages get a
 * square, and their order, stay trust-based, never paid (see `pickTiles` in
 * lib/map/rankListings.ts).
 */
export async function GET() {
  const supabase = await createClient()
  const jobsOpen = isFeatureEnabled('jobsOpen')
  const discoverRefresh = isFeatureEnabled('discoverRefresh')
  // Ticket 344: read page by page. The hosted API stops at 1,000 rows without
  // an error (ticket 278), so one plain select would start dropping pins once
  // The BLACQList passes that many published pages.
  const { data, error } = await readAllRows<Row>((afterId, limit) => {
    let q = supabase
      .from('listings')
      .select(MAP_SELECT, { count: 'exact' })
      .eq('status', 'published')
      .eq('discover_hold', false)
      .is('deleted_at', null)
      // The same guard every list path applies (search_listings_faceted, the
      // PostgREST branch in lib/services/search.ts, getFacetCounts). Without it a
      // listing flagged inactive, duplicate, incorrect or spam disappears from
      // every grid and still sits on the map as a pin, which is the one surface a
      // visitor is most likely to drive to. Latent today (0 flagged rows in
      // production) and cheap to close before it is not.
      .eq('flag_status', 'none')
    // Jobs stay off the map while they are off everywhere else (the grid and
    // the counts already drop them), so the two views agree.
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

  if (error) {
    return NextResponse.json({ error: 'Could not load map listings' }, { status: 500 })
  }

  const features = data
    .filter((row) => {
      const d = row.listing_details_business
      return d && typeof d.lat === 'number' && typeof d.lng === 'number'
    })
    .map((row) => {
      const d = row.listing_details_business!
      // Ticket 436: with the refresh on, a card shows the cover Discover shows,
      // at any level. pinImage() keeps covers off the pins below Verified.
      const showPhoto =
        discoverRefresh || row.trust_tier === 'verified' || row.trust_tier === 'certified'
      // Logo markers are a claimed+ feature (map-presence ladder level 2+)
      const showLogo = row.trust_tier !== 'unclaimed'
      // Ticket 244: the pin wears the logo only on a paid plan.
      const logoPin = hasLogoPin(row.trust_tier, row.tier)
      const logoSrc =
        showLogo && row.logo_path
          ? row.logo_path.startsWith('http')
            ? row.logo_path
            : `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/listing-media/${row.logo_path}`
          : null
      return {
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [d.lng!, d.lat!] },
        properties: {
          id: row.id,
          name: row.name,
          entityType: row.entity_type,
          href: buildEntityUrl(row.entity_type, row.cities?.slug, row.slug),
          category: row.categories?.name ?? null,
          categorySlug: row.categories?.slug ?? null,
          citySlug: row.cities?.slug ?? null,
          cityName: row.cities?.name ?? d.city_text ?? null,
          // The same address the public page shows, so directions open on the
          // business instead of raw coordinates.
          street: d.address_line_1 ?? null,
          state: row.cities?.states?.code ?? d.state ?? null,
          zip: d.zip ?? null,
          trustTier: row.trust_tier,
          logoSrc,
          logoPin,
          ownershipLabel: row.ownership_label,
          avgRating: row.avg_rating,
          reviewCount: row.review_count,
          isFeatured: row.is_featured,
          isSponsored: row.is_sponsored,
          priceRange: d.price_range,
          hours: d.hours ?? null,
          coverSrc: showPhoto
            ? resolveCoverImage(row.cover_image_path, row.entity_type, row.id).src
            : null,
        },
      }
    })

  return NextResponse.json(
    { type: 'FeatureCollection', features },
    { headers: { 'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600' } }
  )
}
