'use server'

import type { SupabaseClient } from '@supabase/supabase-js'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getOwnerSession } from '@/lib/dashboard/guard'
import { eventCityFor } from '@/lib/events/eventCity'
import { submittedZone, wallTimeToIso } from '@/lib/events/eventZone'
import { mapEventVenue } from '@/lib/listings/eventGeocode'
import { buildEntityUrl } from '@/lib/listings/url'

export type UpdateEventDetailsState = { success: true } | { error: string; field?: string } | null

/** Saves when, where and what. Tickets have their own section and action (ticket 453). */
export async function updateEventDetailsAction(
  _prev: UpdateEventDetailsState,
  formData: FormData
): Promise<UpdateEventDetailsState> {
  const owner = await getOwnerSession()
  if (!owner) return { error: 'You must be signed in to edit this event.' }

  const listingId = formData.get('listing_id')?.toString().trim() ?? ''
  if (!listingId) return { error: 'Missing listing ID.' }

  const startsAtRaw = formData.get('starts_at')?.toString().trim() ?? ''
  const endsAtRaw = formData.get('ends_at')?.toString().trim() || ''
  const isOnline = formData.get('is_online') === 'true'
  const venueName = formData.get('venue_name')?.toString().trim() || null
  const venueAddress = formData.get('venue_address')?.toString().trim() || null
  const cityText = formData.get('city_text')?.toString().trim() || null
  const stateText = formData.get('state_text')?.toString().trim() || null
  const description = formData.get('description')?.toString().trim() || null
  const organizerRaw = formData.get('organizer_listing_id')?.toString().trim() || ''

  // Ticket 454: the times are on the clock where the event is held.
  const timezone = submittedZone(formData.get('timezone'), stateText)
  const startsAtIso = wallTimeToIso(startsAtRaw, timezone)
  if (!startsAtIso) return { error: 'Enter a valid start date and time.', field: 'starts_at' }
  let endsAtIso: string | null = null
  if (endsAtRaw) {
    endsAtIso = wallTimeToIso(endsAtRaw, timezone)
    if (!endsAtIso) return { error: 'Enter a valid end date and time.', field: 'ends_at' }
    if (endsAtIso < startsAtIso) return { error: 'End must be after the start.', field: 'ends_at' }
  }
  if (!isOnline && !venueName) {
    return { error: 'Add a venue name, or mark the event online.', field: 'venue_name' }
  }

  const supabase = await createClient()
  const { data: listing } = await supabase
    .from('listings')
    .select('id, slug, status, entity_type, city_id, cities(slug)')
    .eq('id', listingId)
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!listing || listing.entity_type !== 'event') {
    return { error: 'Event not found or you do not have permission to edit it.' }
  }

  // Validate the organizer is a listing this owner controls (if provided).
  let organizerId: string | null = null
  if (organizerRaw) {
    const { data: org } = await supabase
      .from('listings')
      .select('id')
      .eq('id', organizerRaw)
      .eq('owner_user_id', owner.user.id)
      .is('deleted_at', null)
      .maybeSingle()
    if (org) organizerId = org.id
  }

  const sb = supabase as unknown as SupabaseClient
  const { data: before } = await sb
    .from('listing_details_event')
    .select('is_online, city_text, state')
    .eq('listing_id', listingId)
    .maybeSingle()

  const { error } = await sb
    .from('listing_details_event')
    .update({
      starts_at: startsAtIso,
      ends_at: endsAtIso,
      timezone,
      is_online: isOnline,
      venue_name: venueName,
      venue_address: venueAddress,
      city_text: cityText,
      state: stateText,
      description,
      organizer_listing_id: organizerId,
    })
    .eq('listing_id', listingId)

  if (error) return { error: 'Failed to save event details. Please try again.' }

  // Ticket 414: the venue's map point, for Plan Your Day. Best effort.
  const venue = { isOnline, venueAddress, cityText, state: stateText }
  const point = await mapEventVenue(sb, listingId, venue)

  // Ticket 457: the city Plan Your Day and This Week find it by. An event that
  // has one keeps it until its city changes, so a city our team set stays.
  // Undefined means leave it alone.
  const sameCity =
    !before ||
    (before.is_online === isOnline && before.city_text === cityText && before.state === stateText)
  const city = listing.city_id && sameCity ? undefined : await eventCityFor(sb, venue, point ?? null)

  // Keep the parent listing's location_type consistent with the online toggle.
  const { error: placeError } = await supabase
    .from('listings')
    .update({
      location_type: isOnline ? 'virtual' : 'physical',
      ...(city !== undefined ? { city_id: city?.id ?? null } : {}),
    })
    .eq('id', listingId)
  if (placeError) {
    console.error(JSON.stringify({ level: 'error', op: 'event_place', listingId, code: placeError.code }))
  }

  // The city is part of the page's address, so a move refreshes both.
  if (listing.status === 'published' && listing.slug) {
    const oldSlug = (listing.cities as { slug: string } | null)?.slug
    const newSlug = city === undefined || placeError ? oldSlug : city?.slug
    for (const path of new Set([oldSlug, newSlug].map((s) => buildEntityUrl(listing.entity_type, s, listing.slug!)))) {
      revalidatePath(path)
    }
  }
  revalidatePath(`/dashboard/pages/${listingId}/edit`)

  return { success: true }
}
