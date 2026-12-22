import { notFound } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { requireOwner } from '@/lib/dashboard/guard'
import {
  HOURS_OVERRIDE_COLUMNS,
  futureDateKey,
  toHoursOverrides,
} from '@/lib/listings/hoursOverrides'
import { ToolNote, ToolPage } from '@/components/signed-in/owner/ToolPage'
import { SpecialHoursTool } from '@/components/signed-in/owner/SpecialHoursTool'

// Holiday and special hours for one page (ticket 196). All plans; business
// pages only, since a job or an event has no weekly hours.

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ entityId: string }>
}

export default async function SpecialHoursPage({ params }: Props) {
  const { entityId } = await params
  const owner = await requireOwner()
  const supabase = await createClient()

  const { data: listing } = await supabase
    .from('listings')
    .select('id, name, entity_type, status')
    .eq('id', entityId)
    .eq('owner_user_id', owner.user.id)
    .is('deleted_at', null)
    .maybeSingle()
  if (!listing) notFound()
  const business = listing.entity_type !== 'job' && listing.entity_type !== 'event'

  // Ticket 423: board v3.
  const rows = business
    ? await supabase
        .from('listing_hours_overrides')
        .select(HOURS_OVERRIDE_COLUMNS)
        .eq('listing_id', listing.id)
        .gte('date', futureDateKey(new Date(), -1))
        .order('date', { ascending: true })
    : null
  return (
    <ToolPage
      page={listing}
      tool="special-hours"
      title="Special Hours"
      hidden={business ? 'These' : undefined}
      sub={
        <>
          Holidays and one-off days. These show on your page in place of your{' '}
          <Link
            href={`/dashboard/pages/${listing.id}/edit#hours`}
            className="font-semibold text-amber underline underline-offset-4 hover:text-ink"
          >
            usual hours
          </Link>
          .
        </>
      }
    >
      {!business ? (
        <ToolNote>
          Special hours are for business pages. A {listing.entity_type} page doesn&rsquo;t have
          weekly hours.
        </ToolNote>
      ) : rows?.error ? (
        <ToolNote problem>We couldn&rsquo;t load these right now. Try again in a moment.</ToolNote>
      ) : (
        <SpecialHoursTool listingId={listing.id} initial={toHoursOverrides(rows?.data)} />
      )}
    </ToolPage>
  )
}
