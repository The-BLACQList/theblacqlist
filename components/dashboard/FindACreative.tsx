import Link from 'next/link'
import { RADIUS_OPTIONS, roundCoord } from '@/lib/listings/location-params'

// =============================================================================
// Find a Creative (tickets 300 and 312)
// =============================================================================
// Founder rule (2026-12-01): photos that show what a customer is buying must be
// real, and owners who need them should be pointed at the photographers,
// videographers and graphic designers already on The BLACQList. Shown under the
// gallery upload (full) and as one soft line next to the banner, post and video
// uploads.
//
// Ticket 312 (2026-12-03): the links stay local. Best first:
//   1. The page's own map point: Discover within 25 miles of it. This also finds
//      pros who travel in from a nearby city, which a strict city filter misses.
//   2. The page's city: /discover/[citySlug] takes a category.
//   3. The national list.
// =============================================================================

export const CREATIVE_CATEGORIES = [
  // The parent category, so every photography and video subcategory under it
  // (portrait, wedding, event, commercial, real estate, reels) is included.
  { slug: 'photography-videography', label: 'Photographers & Videographers' },
  { slug: 'graphic-design', label: 'Graphic Designers' },
] as const

/** How far from the page Find a Creative looks. The widest radius Discover offers. */
export const CREATIVE_RADIUS_MILES = 25 satisfies (typeof RADIUS_OPTIONS)[number]

/** A page's map point. */
export interface CreativeNear {
  lat: number
  lng: number
}

/** Where the owner's page is, as far as we know it. Every part is optional. */
export interface CreativeArea {
  citySlug?: string | null
  near?: CreativeNear | null
}

/**
 * A map point from a database row, or null when it is missing or out of range.
 * `numeric` columns can come back as strings, so both are read.
 */
export function toCreativeNear(lat: unknown, lng: unknown): CreativeNear | null {
  if (lat === null || lat === undefined || lng === null || lng === undefined) return null
  if (lat === '' || lng === '') return null
  const la = Number(lat)
  const ln = Number(lng)
  if (!Number.isFinite(la) || !Number.isFinite(ln)) return null
  if (la < -90 || la > 90 || ln < -180 || ln > 180) return null
  return { lat: la, lng: ln }
}

export function creativeHref(
  category: string,
  citySlug?: string | null,
  near?: CreativeNear | null
): string {
  const point = near ? toCreativeNear(near.lat, near.lng) : null
  if (point) {
    // Rounded to about 110 m, the same as Near You: these go into a URL.
    const params = new URLSearchParams({
      tab: 'creators',
      category,
      lat: String(roundCoord(point.lat)),
      lng: String(roundCoord(point.lng)),
      radius: String(CREATIVE_RADIUS_MILES),
    })
    return `/discover?${params.toString()}`
  }
  // Photographers and designers are on the Creators tab (ticket 326).
  const q = `?tab=creators&category=${encodeURIComponent(category)}`
  return citySlug ? `/discover/${encodeURIComponent(citySlug)}${q}` : `/discover${q}`
}

interface Props extends CreativeArea {
  /** One quiet line instead of the boxed note. */
  soft?: boolean
  className?: string
}

export function FindACreative({ citySlug, near, soft = false, className = '' }: Props) {
  const [photo, design] = CREATIVE_CATEGORIES
  // "Local" only when the links really are filtered to the page's area.
  const local = citySlug || toCreativeNear(near?.lat, near?.lng) ? 'local ' : ''
  const photoLink = (
    <Link
      href={creativeHref(photo.slug, citySlug, near)}
      className="underline underline-offset-2 hover:text-brand-black"
    >
      {photo.label}
    </Link>
  )

  if (soft) {
    return (
      <p className={`font-body text-xs text-charcoal-soft look-new:text-sm look-new:text-charcoal ${className}`} data-find-a-creative="soft">
        Need better photos or video? Find {local}
        {photoLink} on The BLACQList.
      </p>
    )
  }

  return (
    <div
      className={`rounded-lg border border-charcoal/10 bg-charcoal/[0.03] px-3 py-2.5 ${className}`}
      data-find-a-creative="full"
    >
      <p className="font-subhead text-sm font-semibold text-brand-black look-new:text-base">Need Better Photos or Video?</p>
      <p className="font-body text-xs text-charcoal-soft mt-0.5 look-new:text-sm look-new:text-charcoal">
        Find {local}
        {photoLink} and{' '}
        <Link
          href={creativeHref(design.slug, citySlug, near)}
          className="underline underline-offset-2 hover:text-brand-black"
        >
          {design.label}
        </Link>{' '}
        on The BLACQList.
      </p>
    </div>
  )
}
