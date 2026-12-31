import { formatEventDay } from '@/lib/events/eventZone'
import type { DiscoveryEntity, LocationType } from '@/types'
import { placeLabel } from '@/lib/listings/place'
import { buildEntityUrl } from '@/lib/listings/url'

// What a card says about a listing, shared by EntityCard and DiscoverCard
// (ticket 436), so the two can't drift apart.

// Only events and jobs keep a type pill: "Event" and "Job" tell a shopper
// something the category doesn't. Every other type is covered by the category
// chip (founder decision 2026-10-16), so "Business" no longer repeats on each card.
export const TYPE_PILL_LABELS: Partial<Record<DiscoveryEntity['entity_type'], string>> = {
  event: 'Event',
  job: 'Job',
}

/**
 * What the card's location line says for each of the six live
 * `listings.location_type` values (migration 20260524000001). `standalone`
 * replaces the city line — a virtual business has no meaningful city to show —
 * and `suffix` appends to it.
 *
 * Exhaustive over LocationType on purpose: a seventh value added to the CHECK
 * fails this build instead of quietly rendering nothing. Until 2026-08-15 this
 * was three `if` branches testing the PRE-migration names ('online',
 * 'virtual-services', 'ships-nationwide'), which had matched no row since May,
 * while the four values the DB actually serves had no branch at all — so an
 * online-only listing with no city read "Multiple Locations".
 */
const LOCATION_COPY: Record<LocationType, { standalone?: string; suffix?: string }> = {
  physical: {},
  virtual: { standalone: 'Online only' },
  national: { standalone: 'Ships nationwide' },
  hybrid: { suffix: 'Storefront & online' },
  service_area: { suffix: 'Comes to you' },
  traveling: { suffix: 'Mobile' },
}

export function getLocationString(entity: DiscoveryEntity, refresh: boolean): string {
  const { location_type } = entity
  const copy =
    refresh && location_type === 'service_area'
      ? { ...LOCATION_COPY.service_area, suffix: 'Comes to You' }
      : LOCATION_COPY[location_type]
  if (copy?.standalone) return copy.standalone
  const base = placeLabel(entity)
  if (base) {
    return copy?.suffix ? `${base} · ${copy.suffix}` : base
  }
  return 'Multiple Locations'
}

export function getEntityHref(entity: DiscoveryEntity): string {
  return buildEntityUrl(entity.entity_type, entity.city?.slug, entity.slug)
}

/** "Sat, Dec 19", on the event's own calendar. */
export function formatEventDate(entity: Pick<DiscoveryEntity, 'event_starts_at' | 'event_timezone'>): string {
  return entity.event_starts_at ? formatEventDay(entity.event_starts_at, entity.event_timezone) : ''
}
