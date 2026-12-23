import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/dashboard/guard'
import { documentLimit } from '@/lib/stripe/features'
import { DOCUMENT_COLUMNS, toOwnerDocuments } from '@/lib/listings/documents'
import { DocumentsManager } from '@/components/dashboard/DocumentsManager'
import { ToolNote, ToolPage } from '@/components/signed-in/owner/ToolPage'

// Documents for one page (ticket 194): the menu, the rate card, the
// commission guide. Business pages only: a job or an event has no Offerings
// heading to carry them.

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ entityId: string }>
}

export default async function DocumentsPage({ params }: Props) {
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
    tool: 'documents',
    title: 'Documents',
    sub: 'Your menu, rate card or commission guide, as a PDF. Visitors download it from the button next to your Offerings heading.',
  }

  if (listing.entity_type === 'job' || listing.entity_type === 'event') {
    return (
      <ToolPage {...tool}>
        <ToolNote>
          Documents are for business pages. A {listing.entity_type} page doesn&rsquo;t show them.
        </ToolNote>
      </ToolPage>
    )
  }

  const { data: rows, error } = await supabase
    .from('listing_documents')
    .select(DOCUMENT_COLUMNS)
    .eq('listing_id', listing.id)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })

  const limit = documentLimit(listing.tier)

  const manager = (
    <DocumentsManager
      listingId={listing.id}
      initial={toOwnerDocuments(rows)}
      limit={limit}
      upgradeTo={
        listing.tier === 'premium'
          ? null
          : limit === 0
            ? 'Starter'
            : limit < 3
              ? 'Growth'
              : 'Premium'
      }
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
