import { LOCATION_TYPE_META, VALID_LOCATION_TYPES } from '@/lib/constants/listing'
import type { EntityType, LocationType } from '@/types'

export const ENTITY_TYPES: { value: EntityType; label: string }[] = [
  { value: 'business', label: 'Businesses' },
  { value: 'restaurant', label: 'Restaurants' },
  { value: 'service_provider', label: 'Services' },
  { value: 'professional', label: 'Professionals' },
  { value: 'creative', label: 'Creatives' },
  { value: 'creator', label: 'Creators' },
  { value: 'event', label: 'Events' },
  { value: 'job', label: 'Jobs' },
  { value: 'vendor', label: 'Vendors' },
]

/**
 * The Type filter's options since ticket 322: collections inside Businesses
 * (Restaurants, Services, Professionals, Vendors, and Jobs while that flag is
 * on). Creators and Events are tabs now, and "Businesses" is the tab itself,
 * so neither is a type to pick. Creatives left with ticket 326: the people
 * who make work are on the Creators tab, and an old `?type=creative` link
 * opens it. ENTITY_TYPES keeps all nine for the admin queue and the chip
 * labels.
 */
export const COLLECTION_TYPES = ENTITY_TYPES.filter(
  ({ value }) =>
    value !== 'business' && value !== 'creator' && value !== 'event' && value !== 'creative'
)

/**
 * Where a business operates — the axis that answers "show me the online-only and
 * no-permanent-address businesses". Values are the live `listings.location_type`
 * CHECK (migration 20260524000001); labels are plain language, not the raw slugs.
 * No per-option counts, matching Ownership and Trust Level below.
 *
 * Derived from LOCATION_TYPE_META rather than recopied: this list and the entity
 * page disagreed about what to call a `service_area` business until 2026-09-03.
 * The chip order is the CHECK's own order.
 */
export const LOCATION_TYPES: { value: LocationType; label: string }[] =
  VALID_LOCATION_TYPES.map((value) => ({ value, label: LOCATION_TYPE_META[value].label }))

export const TRUST_TIERS: { value: string; label: string }[] = [
  { value: 'claimed', label: 'Claimed' },
  { value: 'verified', label: 'Verified' },
  { value: 'certified', label: 'Certified' },
]

// Every entity_type the DB serves now has a chip above, so this map needs no
// extra entries. It previously carried 'restaurant' and 'service_provider' as
// hand-added overrides under a comment calling them "DB-only types outside the
// TS union" — that comment was stale from 2026-08-13, when the union gained both.
export const ENTITY_TYPE_LABEL: Record<string, string> = Object.fromEntries(
  ENTITY_TYPES.map((t) => [t.value, t.label])
)

export const LOCATION_TYPE_LABEL: Record<string, string> = Object.fromEntries(
  LOCATION_TYPES.map((t) => [t.value, t.label])
)

export const TRUST_TIER_LABEL: Record<string, string> = Object.fromEntries(
  TRUST_TIERS.map((t) => [t.value, t.label])
)

// The Ownership facet was removed from the sidebar (founder decision
// 2026-10-16: every listing is assumed Black-owned, Ally is not advertised).
// The `?ownership=` param still parses, so an old bookmarked link keeps a
// removable chip in ActiveFilterChips. This map is what that chip reads.
export const OWNERSHIP_LABEL_MAP: Record<string, string> = {
  black_owned: 'Black-Owned',
  ally: 'Ally',
  black_institution: 'Black Institution',
}
