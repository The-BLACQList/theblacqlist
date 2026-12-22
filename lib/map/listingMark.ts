import { resolveCoverImage, resolveMediaPath } from '@/lib/listings/coverImage'
import { hasLogoPin } from '@/lib/map/rankListings'
import type { MapListing } from '@/lib/map/types'
import type { EntityPageData } from '@/types'

/** What decides how a business looks on a map: everything a pin is drawn from. */
export type ListingMark = Pick<
  MapListing,
  'name' | 'trustTier' | 'logoPin' | 'logoSrc' | 'coverSrc'
>

type MarkSource = Pick<
  EntityPageData,
  'id' | 'name' | 'entity_type' | 'trust_tier' | 'tier' | 'logo_path' | 'cover_image_path'
>

/**
 * The mark a business wears on its own page's map (ticket 440), by the same
 * rules as the main map's feed (app/api/map/listings): a logo needs a claimed
 * page, and a gold pin a paid plan as well.
 */
export function listingMark(entity: MarkSource): ListingMark {
  return {
    name: entity.name,
    trustTier: entity.trust_tier,
    logoPin: hasLogoPin(entity.trust_tier, entity.tier),
    logoSrc: entity.trust_tier === 'unclaimed' ? null : resolveMediaPath(entity.logo_path),
    coverSrc: resolveCoverImage(entity.cover_image_path, entity.entity_type, entity.id).src,
  }
}
