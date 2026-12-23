import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/dashboard/guard'
import { highlightLimit } from '@/lib/stripe/features'
import { HIGHLIGHT_COLUMNS, toOwnerHighlights } from '@/lib/listings/highlights'
import { HighlightsManager } from '@/components/dashboard/HighlightsManager'
import { ToolNote, ToolPage } from '@/components/signed-in/owner/ToolPage'

// Highlights and process steps for one page (ticket 195). Business pages
// only: a job or an event has no highlights block.

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ entityId: string }>
}

export default async function HighlightsPage({ params }: Props) {
  const { entityId } = await params
  const owner = await requireOwner()
  const supabase = await createClient()

  const { data: listing } = await supabase
    .from('listings')
    .select('id, name, entity_type, tier, status')
    .eq('id', entityId)
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .maybeSingle()
  if (!listing) notFound()
  // Ticket 423: the ToolPage frame.
  const tool = {
    page: listing,
    tool: 'highlights',
    title: 'Highlights',
    sub: 'A few icon bullets on why to choose you, or the steps of working with you. Your page shows them in the order you set here.',
  }

  if (listing.entity_type === 'job' || listing.entity_type === 'event') {
    return (
      <ToolPage {...tool}>
        <ToolNote>
          Highlights are for business pages. A {listing.entity_type} page doesn&rsquo;t show them.
        </ToolNote>
      </ToolPage>
    )
  }

  const { data: rows, error } = await supabase
    .from('listing_highlights')
    .select(HIGHLIGHT_COLUMNS)
    .eq('listing_id', listing.id)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })

  const limit = highlightLimit(listing.tier)

  const manager = (
    <HighlightsManager
      listingId={listing.id}
      initial={toOwnerHighlights(rows)}
      limit={limit}
      upgradeTo={limit === 0 ? 'Starter' : limit < 6 ? 'Growth' : null}
    />
  )
  return (
    <ToolPage {...tool} hidden="These">
      {error ? (
        <ToolNote problem>
          We couldn&rsquo;t load these right now. Try again in a moment.
        </ToolNote>
      ) : (
        manager
      )}
    </ToolPage>
  )
}
