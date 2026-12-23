import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/dashboard/guard'
import { canAccess } from '@/lib/stripe/features'
import { CREDENTIAL_COLUMNS, toOwnerCredentials } from '@/lib/listings/credentials'
import { CredentialsManager } from '@/components/dashboard/CredentialsManager'
import { ToolNote, ToolPage } from '@/components/signed-in/owner/ToolPage'

// Credentials, awards and press for one page (ticket 192). Business pages
// only: a job or an event has no credentials block.

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ entityId: string }>
}

export default async function CredentialsPage({ params }: Props) {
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
    tool: 'credentials',
    title: 'Credentials & Press',
    sub: 'Licenses, certifications, awards and press mentions. Your page groups them by kind, in the order you set here.',
  }

  if (listing.entity_type === 'job' || listing.entity_type === 'event') {
    return (
      <ToolPage {...tool}>
        <ToolNote>
          Credentials are for business pages. A {listing.entity_type} page doesn&rsquo;t show them.
        </ToolNote>
      </ToolPage>
    )
  }

  const { data: rows, error } = await supabase
    .from('listing_credentials')
    .select(CREDENTIAL_COLUMNS)
    .eq('listing_id', listing.id)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })

  const canAdd = canAccess(listing.tier, 'credentials')

  const manager = (
    <CredentialsManager
      listingId={listing.id}
      initial={toOwnerCredentials(rows)}
      canAdd={canAdd}
      upgradeTo={canAdd ? null : 'Starter'}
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
