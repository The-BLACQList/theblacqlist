import type { SupabaseClient } from '@supabase/supabase-js'
import { MediaGrid } from '@/components/dashboard/MediaGrid'
import { SaveLabelProvider } from '@/components/dashboard/SaveLabel'
import { VideoSection } from '@/components/dashboard/VideoSection'
import type { FinishVideo } from '@/lib/listings/finishData'
import { mediaTier } from '@/lib/listings/mediaTier'
import { growthIsOpen } from '@/lib/marketplace/entitlements'
import { photoLimit } from '@/lib/stripe/features'
import { upgradeTarget } from '@/lib/stripe/planChecks'

/** Nothing on an event is hidden by a lower plan: an event has no plan of its own. */
const NONE_HIDDEN: ReadonlySet<string> = new Set()

interface Props {
  supabase: SupabaseClient
  userId: string
  listing: {
    id: string
    entity_type: string
    tier: string | null
    status: string | null
    cover_image_path: string | null
  }
  citySlug: string | null
}

/**
 * The event editor's Photos and Video sections (ticket 453): the same two a
 * business page uses, held to the owner's plan.
 */
export async function EventMediaSections({ supabase, userId, listing, citySlug }: Props) {
  const [{ data: media }, { data: videos, error: videosError }, plan, growthOpen] = await Promise.all([
    supabase
      .from('media_attachments')
      .select('id, file_path, file_type, alt_text, display_order')
      .eq('entity_id', listing.id)
      .eq('entity_type', 'listing')
      .order('display_order', { ascending: true }),
    supabase
      .from('listing_videos')
      .select('id, kind, embed_url, file_path')
      .eq('listing_id', listing.id)
      .order('position')
      .order('created_at'),
    mediaTier(supabase, userId, listing),
    growthIsOpen(),
  ])
  const storageUrl = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public`

  return (
    <SaveLabelProvider live={listing.status === 'published'}>
      <div id="photos" className="scroll-mt-24">
        <MediaGrid
          media={media ?? []}
          supabaseStorageUrl={storageUrl}
          listingId={listing.id}
          coverImagePath={listing.cover_image_path}
          citySlug={citySlug}
          // An unread plan shows no count; the upload itself still checks it.
          photoLimit={plan.ok ? photoLimit(plan.value) : null}
          forEvent
        />
      </div>
      <div id="video" className="scroll-mt-24">
        {plan.ok && !videosError ? (
          <VideoSection
            listingId={listing.id}
            videos={(videos as FinishVideo[] | null) ?? []}
            tier={plan.value}
            hiddenIds={NONE_HIDDEN}
            storageUrl={storageUrl}
            upgradeTo={upgradeTarget(plan.value, growthOpen)}
            creativeArea={{ citySlug }}
          />
        ) : (
          <div className="rounded-xl border border-charcoal/10 bg-white px-5 py-4">
            <h2 className="font-headline text-base text-brand-black">Video</h2>
            <p role="alert" className="font-body text-sm text-charcoal mt-1">
              We couldn&rsquo;t load your videos. Refresh the page to try again.
            </p>
          </div>
        )}
      </div>
    </SaveLabelProvider>
  )
}
