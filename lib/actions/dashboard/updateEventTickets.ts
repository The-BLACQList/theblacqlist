'use server'

import type { SupabaseClient } from '@supabase/supabase-js'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getOwnerSession } from '@/lib/dashboard/guard'
import { readEventTickets } from '@/lib/events/tickets'
import { buildEntityUrl } from '@/lib/listings/url'

export type UpdateEventTicketsState = { success: true } | { error: string; field?: string } | null

/** Saves an event's Tickets & Booking section (ticket 453). */
export async function updateEventTicketsAction(
  _prev: UpdateEventTicketsState,
  formData: FormData
): Promise<UpdateEventTicketsState> {
  const owner = await getOwnerSession()
  if (!owner) return { error: 'You must be signed in to edit this event.' }

  const listingId = formData.get('listing_id')?.toString().trim() ?? ''
  if (!listingId) return { error: 'Missing listing ID.' }

  const supabase = await createClient()
  const { data: listing } = await supabase
    .from('listings')
    .select('id, slug, status, entity_type, cities(slug)')
    .eq('id', listingId)
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!listing || listing.entity_type !== 'event') {
    return { error: 'Event not found or you do not have permission to edit it.' }
  }

  const sb = supabase as unknown as SupabaseClient
  const { data: saved } = await sb
    .from('listing_details_event')
    .select('cta_type')
    .eq('listing_id', listingId)
    .maybeSingle()

  const read = readEventTickets(formData, (saved as { cta_type?: string } | null)?.cta_type)
  if (!read.ok) return { error: read.error, field: read.field }

  // An update that matches no row reports no error, so ask for the row back.
  const { data: updated, error } = await sb
    .from('listing_details_event')
    .update({ ...read.value, cta_url: read.value.ticket_url })
    .eq('listing_id', listingId)
    .select('listing_id')
  if (error || !updated || updated.length === 0) {
    return { error: 'Failed to save ticket details. Please try again.' }
  }

  if (listing.status === 'published' && listing.slug) {
    const citySlug = (listing.cities as { slug: string } | null)?.slug
    revalidatePath(buildEntityUrl(listing.entity_type, citySlug, listing.slug))
  }
  revalidatePath(`/dashboard/pages/${listingId}/edit`)

  return { success: true }
}
