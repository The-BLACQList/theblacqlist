'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { getOwnerSession } from '@/lib/dashboard/guard'
import { buildEntityUrl } from '@/lib/listings/url'
import { revalidateOwnerEditors } from '@/lib/dashboard/revalidateEditors'
import { canChooseLook, isPageLook } from '@/lib/entity-page/look'

// =============================================================================
// Choose Your Look (ticket 325)
// =============================================================================
// Saves the look for the top of the owner's full page: cover (Big Cover),
// split (Side by Side) or photo (Photo First). null goes back to the look the
// category suggests. Starter and up; the page ignores a saved look below
// Starter (resolveLook), so a plan change never needs this to run.
//
// Written with the owner's own client, so the "owners update their own
// listings" policy decides, as for the banner. Before migration
// 20261217000000 the column is missing and the update fails: the owner gets
// a plain "couldn't save", nothing else breaks.
// =============================================================================

export type SetPageLookResult = { ok: true } | { ok: false; error: string }

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const NOT_FOUND = 'Page not found, or you can’t edit it.'

export async function setPageLookAction(input: {
  listingId: unknown
  look: unknown
}): Promise<SetPageLookResult> {
  const owner = await getOwnerSession()
  if (!owner) return { ok: false, error: 'Please sign in again.' }

  const listingId = typeof input?.listingId === 'string' ? input.listingId : ''
  if (!UUID_RE.test(listingId)) return { ok: false, error: NOT_FOUND }
  const look = input?.look === null ? null : isPageLook(input?.look) ? input.look : undefined
  if (look === undefined) return { ok: false, error: 'Please pick one of the three looks.' }

  const supabase = await createClient()
  const { data: listing } = await supabase
    .from('listings')
    .select('id, slug, status, entity_type, tier, cities(slug)')
    .eq('id', listingId)
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .maybeSingle()
  if (!listing) return { ok: false, error: NOT_FOUND }
  if (!canChooseLook(listing.tier)) {
    return { ok: false, error: 'Choosing a look comes with Starter.' }
  }

  const { error } = await supabase.from('listings').update({ page_look: look }).eq('id', listingId)
  if (error) return { ok: false, error: 'We couldn’t save your look. Please try again.' }

  if (listing.status === 'published') {
    const citySlug = (listing.cities as { slug: string } | null)?.slug
    if (citySlug && listing.slug) {
      revalidatePath(buildEntityUrl(listing.entity_type, citySlug, listing.slug))
    }
  }
  revalidateOwnerEditors(listingId)
  return { ok: true }
}
