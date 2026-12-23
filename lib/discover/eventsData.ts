import 'server-only'

import { unstable_rethrow } from 'next/navigation'

import { eventsOnPage, orderEvents, type EventGroup, type EventInOrder } from '@/lib/discover/events'
import { discoverPerson } from '@/lib/discover/person'
import { cityLabel } from '@/lib/discover/place'
import { loadListingsByIds, LISTINGS_PAGE_SIZE } from '@/lib/listings/query'
import { createClient } from '@/lib/supabase/server'
import type { DiscoveryEntity } from '@/types'

// Personalized Discover (ticket 446): the reads for Events in date order. The
// search can't sort by date, so the order is read here and the cards after it.

/** The hosted API's own limit. Past events are taken down each night, so it is far off. */
const EVENTS_READ = 1000

export interface EventsInOrder {
  /** This page's events. */
  entities: DiscoveryEntity[]
  /** Every coming event's id, for the count and for what a paid slot may show. */
  ids: ReadonlySet<string>
  groups: EventGroup[]
}

type Dates = { starts_at: string | null; ends_at: string | null }
interface Row {
  id: string
  city_id: string | null
  listing_details_event: Dates | Dates[] | null
}

/** What the Events tab lists: published, not on hold or flagged, dated or not. */
async function readEvents(): Promise<EventInOrder[] | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('listings')
    .select('id, city_id, listing_details_event!listing_details_event_listing_id_fkey(starts_at, ends_at)')
    .eq('entity_type', 'event')
    .eq('status', 'published')
    .eq('flag_status', 'none')
    .eq('discover_hold', false)
    .is('deleted_at', null)
    .order('id')
    .limit(EVENTS_READ)
  if (error || !data) return null
  return (data as unknown as Row[]).map((r) => {
    const dates = Array.isArray(r.listing_details_event) ? r.listing_details_event[0] : r.listing_details_event
    return { listingId: r.id, cityId: r.city_id, startsAt: dates?.starts_at ?? null, endsAt: dates?.ends_at ?? null }
  })
}

/** Their city, or none when it can't be read: the events still go by date. */
async function theirCity() {
  try {
    return (await discoverPerson()).city
  } catch (error) {
    unstable_rethrow(error)
    return null
  }
}

/** One page of Events by date, their city's first. Null when it can't be read, and never throws. */
export async function loadEventsInOrder(page: number, now: Date = new Date()): Promise<EventsInOrder | null> {
  try {
    const [events, city] = await Promise.all([readEvents(), theirCity()])
    if (!events) return null
    const order = orderEvents(events, city?.id ?? null, now)
    const { ids, groups } = eventsOnPage(order, page, LISTINGS_PAGE_SIZE, city && cityLabel(city))
    const entities = await loadListingsByIds(ids)
    // Events we know are there but couldn't load is a failed read, not an empty page.
    if (ids.length > 0 && entities.length === 0) return null
    return { entities, ids: new Set(order.ids), groups }
  } catch (error) {
    unstable_rethrow(error)
    return null
  }
}
