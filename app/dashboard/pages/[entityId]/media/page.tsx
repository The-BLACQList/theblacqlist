import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/dashboard/guard'
import { MediaGrid } from '@/components/dashboard/MediaGrid'
import { photoLimit } from '@/lib/stripe/features'
import { isFeatureEnabled } from '@/lib/env'
import { mediaTier } from '@/lib/listings/mediaTier'
import { ToolPage } from '@/components/signed-in/owner/ToolPage'

interface Props {
  params: Promise<{ entityId: string }>
}

export default async function MediaPage({ params }: Props) {
  const { entityId } = await params
  const owner = await requireOwner()
  const supabase = await createClient()

  const { data: listing } = await supabase
    .from('listings')
    .select('id, name, entity_type, cover_image_path, tier, cities!listings_city_id_fkey(slug)')
    .eq('id', entityId)
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!listing) notFound()
  // Business-shaped pages edit everything in one finish view (ticket 129);
  // old links land on the matching section there.
  if (listing.entity_type !== 'event' && listing.entity_type !== 'job')
    redirect(`/dashboard/pages/${listing.id}/edit?tab=media#photos`)

  const { data: media } = await supabase
    .from('media_attachments')
    .select('id, file_path, file_type, alt_text, display_order')
    .eq('entity_id', entityId)
    .eq('entity_type', 'listing')
    .order('display_order', { ascending: true })

  // Events and jobs have no map point, so Find a Creative uses the city (ticket 312).
  const city = Array.isArray(listing.cities) ? listing.cities[0] : listing.cities
  const citySlug = (city as { slug?: string } | null)?.slug ?? null

  // An event's limit is its owner's plan (ticket 453). Unread, no count shows.
  const plan = await mediaTier(supabase, owner.user.id, listing)

  const supabaseStorageUrl = process.env.NEXT_PUBLIC_SUPABASE_URL + '/storage/v1/object/public'

  const grid = (
    <MediaGrid
      media={media ?? []}
      supabaseStorageUrl={supabaseStorageUrl}
      listingId={listing.id}
      coverImagePath={listing.cover_image_path}
      citySlug={citySlug}
      photoLimit={plan.ok ? photoLimit(plan.value) : null}
      forEvent={listing.entity_type === 'event'}
    />
  )
  // Ticket 423: the ToolPage frame while the refresh is on; today's markup otherwise.
  if (isFeatureEnabled('signedInRefresh'))
    return (
      <ToolPage
        page={listing}
        tool="media"
        title="Media"
        sub="Photos for this page. The one marked Banner leads."
      >
        {grid}
      </ToolPage>
    )

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-headline text-2xl text-brand-black">Media</h1>
        <p className="font-body text-sm text-charcoal-soft mt-0.5">{listing.name}</p>
      </div>

      {grid}
    </div>
  )
}
