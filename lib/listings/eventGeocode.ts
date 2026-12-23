import type { SupabaseClient } from '@supabase/supabase-js'
import { geocodeAddress } from '@/lib/listings/geocode'

// Ticket 414 round 4 (founder 12-20): an event's venue gets a map point when
// the event is saved, so Plan Your Day can measure the trip into it. Online
// events and events with no venue address get none. A geocode that finds
// nothing leaves the point empty (no pin), and is never a failed save.

export interface EventVenue {
  isOnline: boolean
  venueAddress: string | null
  cityText: string | null
  state: string | null
}

/** What to geocode for this venue; null when there's no place to map. */
export function eventGeocodeInput(v: EventVenue): { address: string; city: string | null; state: string | null } | null {
  const address = v.venueAddress?.trim()
  if (v.isOnline || !address) return null
  return { address, city: v.cityText?.trim() || null, state: v.state?.trim() || null }
}

/**
 * Map the venue and write its point (or clear it). Runs after the event's
 * details are saved; a failure is logged and the save stands. Never throws.
 * Returns the point, which also helps place the event in a city (ticket 457).
 */
export async function mapEventVenue(
  sb: SupabaseClient,
  listingId: string,
  venue: EventVenue,
  geocode: typeof geocodeAddress = geocodeAddress
): Promise<{ lat: number; lng: number } | null> {
  try {
    const input = eventGeocodeInput(venue)
    const point = input ? await geocode(input) : null
    const { error } = await sb
      .from('listing_details_event')
      .update({ lat: point?.lat ?? null, lng: point?.lng ?? null })
      .eq('listing_id', listingId)
    if (error) console.error(JSON.stringify({ level: 'error', op: 'event_venue_point', listingId, code: error.code }))
    return point
  } catch {
    console.error(JSON.stringify({ level: 'error', op: 'event_venue_point', listingId, code: 'throw' }))
    return null
  }
}
