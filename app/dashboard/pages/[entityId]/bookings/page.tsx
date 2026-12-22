import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/dashboard/guard'
import { isFeatureEnabled } from '@/lib/env'
import { canAccess } from '@/lib/stripe/features'
import { premiumIsOpen } from '@/lib/marketplace/entitlements'
import {
  BOOKING_INBOX_MAX,
  BOOKING_REQUEST_COLUMNS,
  toBookingSettings,
  toOwnerBookings,
} from '@/lib/listings/booking'
import { BookingsManager } from '@/components/dashboard/BookingsManager'
import { PlanLimitNote } from '@/components/dashboard/PlanLimitNote'
import { ToolNote, ToolPage } from '@/components/signed-in/owner/ToolPage'

// Booking requests for one page (ticket 109): the form's settings and the
// requests that came in. Business pages only. The flag closes the whole page;
// a page below Premium can't switch the form on but still sees and answers
// requests it already has.

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ entityId: string }>
}

export default async function BookingsPage({ params }: Props) {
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
    tool: 'bookings',
    title: 'Bookings',
    sub: 'Requests from your page, and the form members fill in to send one.',
  }

  if (!isFeatureEnabled('bookingRequests')) {
    return (
      <ToolPage {...tool}>
        <ToolNote>Booking requests aren&rsquo;t open yet. We&rsquo;ll let you know.</ToolNote>
      </ToolPage>
    )
  }
  if (listing.entity_type === 'job' || listing.entity_type === 'event') {
    return (
      <ToolPage {...tool}>
        <ToolNote>
          Booking requests are for business pages. A {listing.entity_type} page doesn&rsquo;t
          take them.
        </ToolNote>
      </ToolPage>
    )
  }

  const premium = canAccess(listing.tier, 'booking_requests')
  const [settingsRead, requestsRead, servicesRead, premiumOpen] = await Promise.all([
    supabase
      .from('listing_booking_settings')
      .select('enabled, prompt, ask_date, ask_party_size')
      .eq('listing_id', listing.id)
      .maybeSingle(),
    supabase
      .from('booking_requests')
      .select(BOOKING_REQUEST_COLUMNS)
      .eq('listing_id', listing.id)
      .order('created_at', { ascending: false })
      .limit(BOOKING_INBOX_MAX),
    supabase.from('services').select('id, name').eq('listing_id', listing.id),
    premium ? Promise.resolve(false) : premiumIsOpen(),
  ])

  const serviceNames: Record<string, string> = {}
  for (const s of servicesRead.data ?? []) serviceNames[s.id] = s.name

  const planNote = !premium && (
    <PlanLimitNote upgradeTo={premiumOpen ? 'Premium' : null}>
      Booking requests come with Premium. Requests you already have stay here, and you can still
      answer them.
    </PlanLimitNote>
  )
  const manager = (
    <BookingsManager
      listingId={listing.id}
      canEnable={premium}
      initialSettings={toBookingSettings(settingsRead.data)}
      initialRequests={toOwnerBookings(requestsRead.data)}
      serviceNames={serviceNames}
    />
  )
  return (
    <ToolPage {...tool} hidden="The form">
      {planNote}
      {settingsRead.error || requestsRead.error ? (
        <ToolNote problem>We couldn&rsquo;t load your bookings right now. Try again in a moment.</ToolNote>
      ) : (
        manager
      )}
    </ToolPage>
  )
}
